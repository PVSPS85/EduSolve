/**
 * Edge Function: user-block
 *
 * Creates a mutual communication block from the authenticated caller against another user.
 * Prevents self-blocking and duplicate blocks.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const UserBlockSchema = z.object({
  blocked_user_id: CommonSchemas.uuid,
  reason: z.string().max(500).optional().nullable(),
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, UserBlockSchema);

    // Prevent self-blocking
    if (caller.id === body.blocked_user_id) {
      throw new AppError(400, 'BAD_REQUEST', 'Users cannot block themselves.');
    }

    const supabase = createUserClient(req);

    // Verify target user exists
    const { data: targetProfile, error: profErr } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', body.blocked_user_id)
      .maybeSingle();

    if (profErr) throw new AppError(500, 'DATABASE_ERROR', profErr.message);
    if (!targetProfile) {
      throw new AppError(404, 'NOT_FOUND', 'Target user profile not found.');
    }

    // Insert block record (RLS and check constraints enforce blocker_id = auth.uid())
    const { data: block, error: insertErr } = await supabase
      .from('user_blocks')
      .insert({
        blocker_id: caller.id,
        blocked_user_id: body.blocked_user_id,
        reason: body.reason ?? null,
      })
      .select()
      .single();

    if (insertErr) {
      if (insertErr.code === '23505') {
        throw new AppError(409, 'CONFLICT', 'User is already blocked.');
      }
      throw new AppError(400, 'BAD_REQUEST', insertErr.message);
    }

    return createSuccessResponse(req, { block }, 201);
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
