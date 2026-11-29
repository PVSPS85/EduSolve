/**
 * Edge Function: conversation-list
 *
 * Lists all conversations where the authenticated caller is an active member.
 * Returns joined project titles, organizations, and unread indicators.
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
    const supabase = createUserClient(req);

    // Fetch conversation memberships for caller
    const { data: memberships, error: memErr } = await supabase
      .from('conversation_members')
      .select(`
        conversation_id,
        joined_at,
        last_read_at,
        conversations (
          id,
          type,
          project_id,
          organization_id,
          student_id,
          created_at,
          updated_at,
          projects (
            id,
            title,
            cover_image_path
          ),
          organizations (
            id,
            display_name,
            logo_path
          )
        )
      `)
      .eq('user_id', caller.id)
      .eq('status', 'active')
      .order('joined_at', { ascending: false });

    if (memErr) throw new AppError(500, 'DATABASE_ERROR', memErr.message);

    const conversations = (memberships ?? []).map((m) => ({
      membership: {
        joined_at: m.joined_at,
        last_read_at: m.last_read_at,
      },
      conversation: m.conversations,
    }));

    return createSuccessResponse(req, { conversations });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
