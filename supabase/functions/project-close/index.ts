/**
 * Edge Function: project-close
 *
 * Closes an active or published project and stops accepting new applications.
 * Can only be called by an active owner or manager of the organization.
 * Sets status to 'closed' and records closed_at timestamp.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const ProjectCloseSchema = z.object({
  project_id: CommonSchemas.uuid,
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, ProjectCloseSchema);
    const supabase = createUserClient(req);

    // Fetch project
    const { data: project, error: projErr } = await supabase
      .from('projects')
      .select('id, organization_id, status')
      .eq('id', body.project_id)
      .maybeSingle();

    if (projErr) {
      throw new AppError(500, 'DATABASE_ERROR', projErr.message);
    }
    if (!project) {
      throw new AppError(404, 'NOT_FOUND', 'Project not found.');
    }

    if (project.status === 'closed') {
      throw new AppError(409, 'CONFLICT', 'Project is already closed.');
    }

    // Verify caller is an active owner/manager of the organization
    const { data: membership, error: memErr } = await supabase
      .from('organization_members')
      .select('role, status')
      .eq('organization_id', project.organization_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) {
      throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    }
    if (!membership || membership.status !== 'active' || !['owner', 'manager'].includes(membership.role)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to close this organization project.');
    }

    // Close project via service-role client after explicit caller authorization above
    const adminClient = createServiceRoleClient();
    const { data: closedProject, error: updateErr } = await adminClient
      .from('projects')
      .update({
        status: 'closed',
        closed_at: new Date().toISOString(),
      })
      .eq('id', body.project_id)
      .select()
      .single();

    if (updateErr) {
      throw new AppError(400, 'BAD_REQUEST', updateErr.message);
    }

    return createSuccessResponse(req, { project: closedProject });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
