/**
 * Edge Function: message-list
 *
 * Lists messages in a conversation for an active member.
 * Supports cursor/limit pagination and joins attachment metadata.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient } from '../_shared/supabaseClient.ts';

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'GET') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only GET requests are accepted.');
    }

    const caller = await requireAuth(req);
    const url = new URL(req.url);
    const conversationId = url.searchParams.get('conversation_id');
    const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') ?? '50', 10), 1), 100);
    const beforeTimestamp = url.searchParams.get('before'); // ISO timestamp for cursor pagination

    if (!conversationId) {
      throw new AppError(400, 'BAD_REQUEST', "Missing required query parameter 'conversation_id'.");
    }

    const supabase = createUserClient(req);

    // Verify caller is active member of this conversation
    const { data: member, error: memErr } = await supabase
      .from('conversation_members')
      .select('id, status')
      .eq('conversation_id', conversationId)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    if (!member || member.status !== 'active') {
      throw new AppError(403, 'FORBIDDEN', 'You are not an active member of this conversation.');
    }

    // Build messages query
    let query = supabase
      .from('messages')
      .select(`
        id,
        conversation_id,
        sender_id,
        message_type,
        body,
        reply_to_id,
        created_at,
        edited_at,
        encryption_version,
        sender_device_id,
        message_attachments (
          id,
          storage_path,
          original_file_name,
          mime_type,
          size_bytes
        ),
        profiles:sender_id (
          id,
          display_name,
          avatar_path
        )
      `)
      .eq('conversation_id', conversationId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (beforeTimestamp) {
      query = query.lt('created_at', beforeTimestamp);
    }

    const { data: messages, error: msgErr } = await query;
    if (msgErr) throw new AppError(500, 'DATABASE_ERROR', msgErr.message);

    return createSuccessResponse(req, {
      messages: (messages ?? []).reverse(), // Return chronological order
      count: messages?.length ?? 0,
    });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
