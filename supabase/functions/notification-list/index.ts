/**
 * Edge Function: notification-list
 *
 * Lists notifications for the authenticated user.
 * Supports cursor pagination via before timestamp and unread filtering.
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
    const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') ?? '20', 10), 1), 100);
    const unreadOnly = url.searchParams.get('unread') === 'true';
    const beforeTimestamp = url.searchParams.get('before');

    const supabase = createUserClient(req);

    // Query notifications (RLS enforces recipient_id = auth.uid())
    let query = supabase
      .from('notifications')
      .select('*')
      .eq('recipient_id', caller.id)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (unreadOnly) {
      query = query.is('read_at', null);
    }
    if (beforeTimestamp) {
      query = query.lt('created_at', beforeTimestamp);
    }

    const { data: notifications, error: notifErr } = await query;
    if (notifErr) throw new AppError(500, 'DATABASE_ERROR', notifErr.message);

    return createSuccessResponse(req, {
      notifications: notifications ?? [],
      count: notifications?.length ?? 0,
    });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
