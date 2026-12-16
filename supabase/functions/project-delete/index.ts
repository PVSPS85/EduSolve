/**
 * Edge Function: project-delete
 *
 * Safely deletes an eligible draft or published project owned by an organization
 * the caller can manage (active owner or manager).
 * Rejects deletion if the project is in_progress/completed/closed/archived or
 * has any dependent workspaces, applications, or reviews.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const ProjectDeleteSchema = z.object({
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
    const body = await validateRequestBody(req, ProjectDeleteSchema);
    const supabase = createUserClient(req);

    // 1. Fetch project and verify existence
    const { data: project, error: projErr } = await supabase
      .from('projects')
      .select('id, organization_id, status, title')
      .eq('id', body.project_id)
      .maybeSingle();

    if (projErr) {
      throw new AppError(500, 'DATABASE_ERROR', projErr.message);
    }
    if (!project) {
      throw new AppError(404, 'NOT_FOUND', 'Project not found.');
    }

    // 2. Verify caller is an active owner or manager of the owning organization
    const { data: membership, error: memErr } = await supabase
      .from('organization_members')
      .select('role, status')
      .eq('organization_id', project.organization_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) {
      throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    }
    if (
      !membership ||
      membership.status !== 'active' ||
      !['owner', 'manager'].includes(membership.role)
    ) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'You do not have permission to delete this organization project.',
      );
    }

    // 3. Only draft or published projects are eligible for hard deletion
    if (!['draft', 'published'].includes(project.status)) {
      throw new AppError(
        422,
        'INVALID_STATE',
        `Projects with status '${project.status}' cannot be deleted. Close or archive the project instead.`,
      );
    }

    // 4. Check for dependent records that must be preserved
    const adminClient = createServiceRoleClient();

    const [{ data: workspaces, error: wsErr }, { data: reviews, error: revErr }, { data: apps, error: appErr }] =
      await Promise.all([
        adminClient
          .from('project_workspaces')
          .select('id')
          .eq('project_id', body.project_id)
          .limit(1),
        adminClient
          .from('project_reviews')
          .select('id')
          .eq('project_id', body.project_id)
          .limit(1),
        adminClient
          .from('applications')
          .select('id')
          .eq('project_id', body.project_id)
          .limit(1),
      ]);

    if (wsErr || revErr || appErr) {
      throw new AppError(
        500,
        'DATABASE_ERROR',
        wsErr?.message || revErr?.message || appErr?.message || 'Failed to check project dependencies.',
      );
    }

    if ((workspaces?.length ?? 0) > 0) {
      throw new AppError(
        409,
        'CONFLICT',
        'This project has an active or historical workspace and cannot be deleted. Close the project instead.',
      );
    }

    if ((reviews?.length ?? 0) > 0) {
      throw new AppError(
        409,
        'CONFLICT',
        'This project has review history and cannot be deleted. Close the project instead.',
      );
    }

    if ((apps?.length ?? 0) > 0) {
      throw new AppError(
        409,
        'CONFLICT',
        'This project has existing developer applications and cannot be deleted. Close the listing instead.',
      );
    }

    // 5. Perform safe deletion via service-role client after explicit server-side checks
    const { error: deleteErr } = await adminClient
      .from('projects')
      .delete()
      .eq('id', body.project_id);

    if (deleteErr) {
      throw new AppError(400, 'BAD_REQUEST', deleteErr.message);
    }

    return createSuccessResponse(req, {
      deleted: true,
      project_id: body.project_id,
      title: project.title,
    });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
