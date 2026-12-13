/**
 * Edge Function: project-update
 *
 * Updates an existing draft or active project owned by an organization the caller can manage.
 * Strictly enforces an allowlist of editable project fields.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const ProjectUpdateSchema = z.object({
  project_id: CommonSchemas.uuid,
  changes: z.object({
    title: z.string().trim().min(1).max(180).optional(),
    category: z.string().max(80).optional(),
    short_description: z.string().trim().min(1).max(300).optional(),
    problem_statement: z.string().trim().min(1).max(5000).optional(),
    why_it_matters: z.string().max(3000).optional().nullable(),
    objectives: z.array(z.string().max(300)).max(20).optional(),
    required_skills: z.array(z.string().max(80)).min(1).max(30).optional(),
    expected_deliverables: z.array(z.string().max(300)).max(20).optional(),
    duration_weeks: z.number().int().min(1).max(52).optional(),
    work_mode: z.enum(['remote', 'onsite', 'hybrid']).optional(),
    weekly_commitment_hours: z.number().int().min(1).max(60).optional(),
    team_size_min: z.number().int().min(1).max(20).optional(),
    team_size_max: z.number().int().min(1).max(20).optional(),
    constraints: z.string().max(3000).optional().nullable(),
    material_expenses: z.string().max(1000).optional().nullable(),
    cover_image_path: z.string().max(500).optional().nullable(),
  }).strict(), // Reject unallowlisted fields such as status, organization_id, id, created_by
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, ProjectUpdateSchema);
    const supabase = createUserClient(req);

    // Fetch project and verify existence and owning organization
    const { data: project, error: projErr } = await supabase
      .from('projects')
      .select('id, organization_id, status, team_size_min, team_size_max')
      .eq('id', body.project_id)
      .maybeSingle();

    if (projErr) {
      throw new AppError(500, 'DATABASE_ERROR', projErr.message);
    }
    if (!project) {
      throw new AppError(404, 'NOT_FOUND', 'Project not found.');
    }

    if (project.status === 'completed' || project.status === 'archived') {
      throw new AppError(422, 'INVALID_STATE', `Cannot update a project with status '${project.status}'.`);
    }

    // Verify caller is owner or manager of the organization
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
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to modify this organization project.');
    }

    // Validate team size constraints if updated
    const finalMin = body.changes.team_size_min ?? project.team_size_min;
    const finalMax = body.changes.team_size_max ?? project.team_size_max;
    if (finalMin && finalMax && finalMax < finalMin) {
      throw new AppError(400, 'BAD_REQUEST', 'team_size_max must be greater than or equal to team_size_min.');
    }

    // Perform update via service-role client after explicit caller authorization above
    const adminClient = createServiceRoleClient();
    const { data: updatedProject, error: updateErr } = await adminClient
      .from('projects')
      .update(body.changes)
      .eq('id', body.project_id)
      .select()
      .single();

    if (updateErr) {
      throw new AppError(400, 'BAD_REQUEST', updateErr.message);
    }

    return createSuccessResponse(req, { project: updatedProject });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
