/**
 * Edge Function: workspace-invitation-create
 *
 * Creates a persistent team invitation in public.workspace_invitations.
 * Security validations:
 * 1. Authenticates caller JWT via requireAuth().
 * 2. Caller must be an active member of the workspace (ngo_representative or student_lead).
 * 3. Invitee must exist in public.student_profiles.
 * 4. Rejects duplicate active membership or duplicate pending/accepted invitation (409 CONFLICT).
 * 5. Inserts via service-role client after authorization, appends workspace_activity, and notifies invitee.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const InvitationCreateSchema = z
  .object({
    workspace_id: CommonSchemas.uuid,
    invitee_id: CommonSchemas.uuid,
    invitation_message: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, InvitationCreateSchema);
    const supabase = createUserClient(req);

    if (caller.id === body.invitee_id) {
      throw new AppError(400, 'BAD_REQUEST', 'You cannot invite yourself to a workspace.');
    }

    // 1. Verify caller is an active NGO representative or student lead in this workspace
    const { data: callerMember, error: memErr } = await supabase
      .from('project_members')
      .select('role, status')
      .eq('workspace_id', body.workspace_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    if (
      !callerMember ||
      callerMember.status !== 'active' ||
      !['ngo_representative', 'student_lead'].includes(callerMember.role)
    ) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Only active NGO representatives or student leads may invite collaborators.',
      );
    }

    const adminClient = createServiceRoleClient();

    // 2. Verify invitee has a student profile
    const { data: studentProfile, error: stuErr } = await adminClient
      .from('student_profiles')
      .select('user_id')
      .eq('user_id', body.invitee_id)
      .maybeSingle();

    if (stuErr) throw new AppError(500, 'DATABASE_ERROR', stuErr.message);
    if (!studentProfile) {
      throw new AppError(404, 'NOT_FOUND', 'Target student profile not found.');
    }

    // 3. Reject if invitee is already an active member of this workspace
    const { data: existingMember } = await adminClient
      .from('project_members')
      .select('id')
      .eq('workspace_id', body.workspace_id)
      .eq('user_id', body.invitee_id)
      .eq('status', 'active')
      .maybeSingle();

    if (existingMember) {
      throw new AppError(409, 'CONFLICT', 'This student is already an active workspace member.');
    }

    // 4. Create invitation (unique index enforces one open pending/accepted invite per workspace+invitee)
    const { data: invitation, error: insertErr } = await adminClient
      .from('workspace_invitations')
      .insert({
        workspace_id: body.workspace_id,
        invited_by: caller.id,
        invitee_id: body.invitee_id,
        invitation_message: body.invitation_message ?? null,
        status: 'pending',
      })
      .select()
      .single();

    if (insertErr) {
      if (insertErr.code === '23505') {
        throw new AppError(
          409,
          'CONFLICT',
          'An open invitation already exists for this student in this workspace.',
        );
      }
      throw new AppError(400, 'BAD_REQUEST', insertErr.message);
    }

    // 5. Log workspace activity & notify invitee
    await adminClient.from('workspace_activity').insert({
      workspace_id: body.workspace_id,
      actor_id: caller.id,
      event_type: 'invitation_sent',
      summary: 'Sent a team collaboration invitation to a student.',
      details: {
        invitation_id: invitation.id,
        invitee_id: body.invitee_id,
      },
    });

    await adminClient.from('notifications').insert({
      recipient_id: body.invitee_id,
      notification_type: 'workspace_invitation',
      title: 'Workspace collaboration invitation',
      body: body.invitation_message || 'You have been invited to collaborate in a project workspace.',
      action_url: '/workspaces',
    });

    return createSuccessResponse(req, { invitation }, 201);
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
