/**
 * Edge Function: application-decision
 *
 * Transitions a project application to 'under_review' or 'declined'.
 * Note: Accepting an application and creating a workspace MUST use the transactional
 * database RPC `assign_project_to_student` to ensure atomic workspace creation and capacity enforcement.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const ApplicationDecisionSchema = z.object({
  application_id: CommonSchemas.uuid,
  decision: z.enum(['under_review', 'declined']),
  note: z.string().max(1000).optional().nullable(),
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, ApplicationDecisionSchema);
    const supabase = createUserClient(req);

    // Fetch application and associated project/organization details
    const { data: application, error: appErr } = await supabase
      .from('applications')
      .select(`
        id,
        project_id,
        student_id,
        status,
        projects (
          id,
          organization_id
        )
      `)
      .eq('id', body.application_id)
      .maybeSingle();

    if (appErr) {
      throw new AppError(500, 'DATABASE_ERROR', appErr.message);
    }
    if (!application) {
      throw new AppError(404, 'NOT_FOUND', 'Application not found.');
    }

    if (application.status === 'accepted') {
      throw new AppError(422, 'INVALID_STATE', 'Cannot change status of an accepted application. The student is already assigned to a workspace.');
    }
    if (application.status === 'withdrawn') {
      throw new AppError(422, 'INVALID_STATE', 'Cannot modify a withdrawn application.');
    }

    const project = application.projects as unknown as { id: string; organization_id: string } | null;
    if (!project) {
      throw new AppError(404, 'NOT_FOUND', 'Associated project record not found.');
    }

    // Verify caller has manager, owner, or representative permissions in the project organization
    const { data: membership, error: memErr } = await supabase
      .from('organization_members')
      .select('role, status')
      .eq('organization_id', project.organization_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) {
      throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    }
    if (!membership || membership.status !== 'active' || !['owner', 'manager', 'representative'].includes(membership.role)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to review applications for this organization.');
    }

    // Update application status via service-role client after explicit caller authorization above
    const adminClient = createServiceRoleClient();
    const { data: updatedApp, error: updateErr } = await adminClient
      .from('applications')
      .update({
        status: body.decision,
        reviewed_by: caller.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', body.application_id)
      .select()
      .single();

    if (updateErr) {
      throw new AppError(400, 'BAD_REQUEST', updateErr.message);
    }

    return createSuccessResponse(req, { application: updatedApp });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
