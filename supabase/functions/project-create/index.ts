/**
 * Edge Function: project-create
 *
 * Creates a draft project for an organization the caller can manage.
 * Only verified or pending NGO owners/managers can draft projects.
 * Newly created projects start in 'draft' status.
 */

import { handleCorsPreflight, getCorsHeaders } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const ProjectCreateSchema = z.object({
  organization_id: CommonSchemas.uuid,
  title: CommonSchemas.nonEmptyString(180),
  category: z.string().max(80),
  short_description: CommonSchemas.nonEmptyString(300),
  problem_statement: CommonSchemas.nonEmptyString(5000),
  why_it_matters: z.string().max(3000).optional().nullable(),
  objectives: z.array(z.string().max(300)).max(20).default([]),
  required_skills: z.array(z.string().max(80)).min(1, 'At least one skill is required').max(30),
  expected_deliverables: z.array(z.string().max(300)).max(20).default([]),
  duration_weeks: z.number().int().min(1).max(52).default(4),
  work_mode: z.enum(['remote', 'onsite', 'hybrid']).default('remote'),
  weekly_commitment_hours: z.number().int().min(1).max(60).default(5),
  team_size_min: z.number().int().min(1).max(20).default(1),
  team_size_max: z.number().int().min(1).max(20).default(3),
  constraints: z.string().max(3000).optional().nullable(),
  material_expenses: z.string().max(1000).optional().nullable(),
  cover_image_path: z.string().max(500).optional().nullable(),
}).refine((data) => data.team_size_max >= data.team_size_min, {
  message: 'team_size_max must be greater than or equal to team_size_min',
  path: ['team_size_max'],
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, ProjectCreateSchema);
    const supabase = createUserClient(req);

    // Verify caller is an active owner or manager of the target organization
    const { data: membership, error: memErr } = await supabase
      .from('organization_members')
      .select('role, status')
      .eq('organization_id', body.organization_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) {
      throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    }

    if (!membership || membership.status !== 'active' || !['owner', 'manager'].includes(membership.role)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to create projects for this organization.');
    }

    // Insert draft project via service-role client after explicit caller authorization above
    // (authenticated role has SELECT-only on public.projects by design)
    const adminClient = createServiceRoleClient();
    const { data: project, error: insertErr } = await adminClient
      .from('projects')
      .insert({
        organization_id: body.organization_id,
        created_by: caller.id,
        title: body.title,
        category: body.category,
        short_description: body.short_description,
        problem_statement: body.problem_statement,
        why_it_matters: body.why_it_matters ?? null,
        objectives: body.objectives,
        required_skills: body.required_skills,
        expected_deliverables: body.expected_deliverables,
        duration_weeks: body.duration_weeks,
        work_mode: body.work_mode,
        weekly_commitment_hours: body.weekly_commitment_hours,
        team_size_min: body.team_size_min,
        team_size_max: body.team_size_max,
        constraints: body.constraints ?? null,
        material_expenses: body.material_expenses ?? null,
        cover_image_path: body.cover_image_path ?? null,
        status: 'draft',
      })
      .select()
      .single();

    if (insertErr) {
      throw new AppError(400, 'BAD_REQUEST', insertErr.message);
    }

    return createSuccessResponse(req, { project }, 201);
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
