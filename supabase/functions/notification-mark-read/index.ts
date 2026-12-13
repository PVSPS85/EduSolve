/**
 * Edge Function: notification-mark-read
 *
 * Marks one or all notifications as read for the authenticated caller.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const NotificationMarkReadSchema = z.object({
  notification_id: CommonSchemas.uuid.optional(),
  mark_all: z.boolean().optional(),
}).refine((data) => data.notification_id !== undefined || data.mark_all === true, {
  message: "Either 'notification_id' or 'mark_all: true' must be provided.",
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, NotificationMarkReadSchema);
    const supabase = createUserClient(req);

    const now = new Date().toISOString();
    const adminClient = createServiceRoleClient();

    if (body.mark_all) {
      const { error: updateAllErr } = await adminClient
        .from('notifications')
        .update({ read_at: now })
        .eq('recipient_id', caller.id)
        .is('read_at', null);

      if (updateAllErr) throw new AppError(500, 'DATABASE_ERROR', updateAllErr.message);

      return createSuccessResponse(req, { message: 'All unread notifications marked as read.' });
    }

    // Mark single notification (verify ownership via RLS first)
    const { data: ownedNotif, error: readErr } = await supabase
      .from('notifications')
      .select('id')
      .eq('id', body.notification_id!)
      .eq('recipient_id', caller.id)
      .maybeSingle();

    if (readErr) throw new AppError(500, 'DATABASE_ERROR', readErr.message);
    if (!ownedNotif) {
      throw new AppError(404, 'NOT_FOUND', 'Notification not found or access denied.');
    }

    const { data: updatedNotif, error: updateErr } = await adminClient
      .from('notifications')
      .update({ read_at: now })
      .eq('id', body.notification_id!)
      .eq('recipient_id', caller.id)
      .select()
      .maybeSingle();

    if (updateErr) throw new AppError(500, 'DATABASE_ERROR', updateErr.message);
    if (!updatedNotif) {
      throw new AppError(404, 'NOT_FOUND', 'Notification not found or access denied.');
    }

    return createSuccessResponse(req, { notification: updatedNotif });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
