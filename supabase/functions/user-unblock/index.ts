/**
 * Edge Function: user-unblock
 *
 * Removes an existing user block created by the authenticated caller.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const UserUnblockSchema = z.object({
  blocked_user_id: CommonSchemas.uuid,
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, UserUnblockSchema);
    const supabase = createUserClient(req);

    // Delete block where blocker_id = caller.id
    const { data: deleted, error: delErr } = await supabase
      .from('user_blocks')
      .delete()
      .eq('blocker_id', caller.id)
      .eq('blocked_user_id', body.blocked_user_id)
      .select()
      .maybeSingle();

    if (delErr) throw new AppError(500, 'DATABASE_ERROR', delErr.message);
    if (!deleted) {
      throw new AppError(404, 'NOT_FOUND', 'Active block record not found for this user.');
    }

    return createSuccessResponse(req, { message: 'User unblocked successfully.' });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
