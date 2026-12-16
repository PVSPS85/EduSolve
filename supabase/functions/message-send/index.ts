/**
 * Edge Function: message-send
 *
 * Sends a message within a conversation.
 * Enforces:
 * 1. Authenticated caller membership in conversation.
 * 2. Block checking: rejects sending if an active block exists with conversation counterpart.
 * 3. Idempotency via client_message_id.
 * 4. Message size (body <= 10,000 characters).
 * 5. Updates conversation updated_at and marks caller last_read_at.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const MessageSendSchema = z.object({
  conversation_id: CommonSchemas.uuid,
  client_message_id: CommonSchemas.uuid.optional(),
  message_type: z.enum(['text', 'image', 'file', 'system']).default('text'),
  body: z.string().max(10000).optional().nullable(),
  reply_to_id: CommonSchemas.uuid.optional().nullable(),
  encryption_version: z.enum(['signal_v1']).optional().nullable(),
  sender_device_id: z.string().max(128).optional().nullable(),
}).refine((data) => {
  if (data.message_type === 'text' && (!data.body || data.body.trim().length === 0)) {
    return false;
  }
  return true;
}, {
  message: 'Text messages must have a non-empty body.',
  path: ['body'],
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, MessageSendSchema);
    const supabase = createUserClient(req);

    // 1. Verify caller is an active member of this conversation
    const { data: membership, error: memErr } = await supabase
      .from('conversation_members')
      .select('id, status')
      .eq('conversation_id', body.conversation_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    if (!membership || membership.status !== 'active') {
      throw new AppError(403, 'FORBIDDEN', 'You are not an active member of this conversation.');
    }

    // 2. Fetch conversation details to inspect counterpart for direct conversations
    const { data: conv } = await supabase
      .from('conversations')
      .select('id, type, student_id, created_by')
      .eq('id', body.conversation_id)
      .single();

    if (conv && conv.type === 'direct') {
      const { data: otherMembers } = await supabase
        .from('conversation_members')
        .select('user_id')
        .eq('conversation_id', body.conversation_id)
        .eq('status', 'active')
        .neq('user_id', caller.id);

      const counterpartIds = (otherMembers ?? []).map((m) => m.user_id);
      if (counterpartIds.length === 0) {
        throw new AppError(400, 'BAD_REQUEST', 'You cannot send direct messages without another participant.');
      }

      for (const counterpartId of counterpartIds) {
        const { data: block } = await supabase
          .from('user_blocks')
          .select('id')
          .or(`and(blocker_id.eq.${caller.id},blocked_user_id.eq.${counterpartId}),and(blocker_id.eq.${counterpartId},blocked_user_id.eq.${caller.id})`)
          .maybeSingle();

        if (block) {
          throw new AppError(403, 'FORBIDDEN', 'Cannot send messages to a blocked user.');
        }
      }
    }

    // 2b. If reply_to_id provided, verify parent message belongs to this conversation and is not deleted
    if (body.reply_to_id) {
      const { data: parentMsg, error: parentErr } = await supabase
        .from('messages')
        .select('id, conversation_id, deleted_at')
        .eq('id', body.reply_to_id)
        .maybeSingle();

      if (parentErr) throw new AppError(500, 'DATABASE_ERROR', parentErr.message);
      if (!parentMsg || parentMsg.conversation_id !== body.conversation_id || parentMsg.deleted_at !== null) {
        throw new AppError(400, 'BAD_REQUEST', 'Referenced reply message does not exist in this conversation.');
      }
    }

    // 3. Idempotency check via client_message_id
    if (body.client_message_id) {
      const { data: existingMsg } = await supabase
        .from('messages')
        .select('*')
        .eq('sender_id', caller.id)
        .eq('client_message_id', body.client_message_id)
        .maybeSingle();

      if (existingMsg) {
        return createSuccessResponse(req, { message: existingMsg });
      }
    }

    // 4. Insert message via service-role client after explicit membership & block checks
    const adminClient = createServiceRoleClient();
    const { data: message, error: insertErr } = await adminClient
      .from('messages')
      .insert({
        conversation_id: body.conversation_id,
        sender_id: caller.id,
        message_type: body.message_type,
        body: body.body ?? null,
        reply_to_id: body.reply_to_id ?? null,
        client_message_id: body.client_message_id ?? null,
        encryption_version: body.encryption_version ?? null,
        sender_device_id: body.sender_device_id ?? null,
      })
      .select()
      .single();

    if (insertErr) throw new AppError(400, 'BAD_REQUEST', insertErr.message);

    // 5. Update last_read_at for sender and conversation updated_at
    const now = new Date().toISOString();
    await adminClient
      .from('conversation_members')
      .update({ last_read_at: now })
      .eq('conversation_id', body.conversation_id)
      .eq('user_id', caller.id);

    await adminClient
      .from('conversations')
      .update({ updated_at: now })
      .eq('id', body.conversation_id);

    return createSuccessResponse(req, { message }, 201);
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
