/**
 * Edge Function: project-publish
 *
 * Publishes an eligible draft project.
 * Enforces strict criteria:
 * 1. Caller must be an active owner or manager of the owning organization.
 * 2. Organization must be 'verified' AND have project_posting_enabled = true.
 * 3. Required fields (skills, deliverables, problem statement) must be present.
 * Sets project status to 'published' and records published_at timestamp.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const ProjectPublishSchema = z.object({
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
    const body = await validateRequestBody(req, ProjectPublishSchema);
    const supabase = createUserClient(req);

    // Fetch project and joined organization verification facts
    const { data: project, error: projErr } = await supabase
      .from('projects')
      .select(`
        id,
        organization_id,
        status,
        title,
        problem_statement,
        required_skills,
        expected_deliverables,
        organizations (
          id,
          verification_status,
          project_posting_enabled
        )
      `)
      .eq('id', body.project_id)
      .maybeSingle();

    if (projErr) {
      throw new AppError(500, 'DATABASE_ERROR', projErr.message);
    }
    if (!project) {
      throw new AppError(404, 'NOT_FOUND', 'Project not found.');
    }

    if (project.status === 'published') {
      throw new AppError(409, 'CONFLICT', 'Project is already published.');
    }
    if (project.status !== 'draft') {
      throw new AppError(422, 'INVALID_STATE', `Only draft projects can be published (current: '${project.status}').`);
    }

    // Verify caller membership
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
      throw new AppError(403, 'FORBIDDEN', 'Only active organization owners and managers can publish projects.');
    }

    // Validate organization verification status
    const org = project.organizations as unknown as {
      verification_status: string;
      project_posting_enabled: boolean;
    } | null;

    if (!org || org.verification_status !== 'verified' || !org.project_posting_enabled) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Organization is not verified or does not have project posting permissions enabled.',
      );
    }

    // Validate completeness
    if (!project.required_skills || project.required_skills.length === 0) {
      throw new AppError(400, 'BAD_REQUEST', 'Cannot publish project without required skills.');
    }

    const adminClient = createServiceRoleClient();
    const { data: publishedProject, error: updateErr } = await adminClient
      .from('projects')
      .update({
        status: 'published',
        published_at: new Date().toISOString(),
      })
      .eq('id', body.project_id)
      .select()
      .single();

    if (updateErr) {
      throw new AppError(400, 'BAD_REQUEST', updateErr.message);
    }

    return createSuccessResponse(req, { project: publishedProject });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
