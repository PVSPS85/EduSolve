/**
 * Edge Function: message-mark-read
 *
 * Updates caller's last_read_at timestamp in public.conversation_members.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const MessageMarkReadSchema = z.object({
  conversation_id: CommonSchemas.uuid,
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, MessageMarkReadSchema);
    const supabase = createUserClient(req);

    const now = new Date().toISOString();

    // Verify active conversation membership under RLS first
    const { data: existingMember, error: memErr } = await supabase
      .from('conversation_members')
      .select('conversation_id')
      .eq('conversation_id', body.conversation_id)
      .eq('user_id', caller.id)
      .eq('status', 'active')
      .maybeSingle();

    if (memErr) throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    if (!existingMember) {
      throw new AppError(403, 'FORBIDDEN', 'You are not an active member of this conversation.');
    }

    const adminClient = createServiceRoleClient();
    const { data: member, error: updateErr } = await adminClient
      .from('conversation_members')
      .update({ last_read_at: now })
      .eq('conversation_id', body.conversation_id)
      .eq('user_id', caller.id)
      .eq('status', 'active')
      .select('conversation_id, user_id, last_read_at')
      .maybeSingle();

    if (updateErr) throw new AppError(500, 'DATABASE_ERROR', updateErr.message);
    if (!member) {
      throw new AppError(403, 'FORBIDDEN', 'You are not an active member of this conversation.');
    }

    return createSuccessResponse(req, { last_read_at: member.last_read_at });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
