/**
 * Edge Function: workspace-student-search
 *
 * Privacy-safe student discovery endpoint for inviting collaborators into a workspace.
 * Security validations:
 * 1. Authenticates caller JWT via requireAuth().
 * 2. Requires caller to be an active NGO representative or student lead in target workspace_id.
 * 3. Returns ONLY non-sensitive public discovery fields (never email, phone, or private info).
 * 4. Excludes students already active in the workspace or with an open pending/accepted invitation.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const StudentSearchSchema = z
  .object({
    workspace_id: CommonSchemas.uuid,
    query: z.string().trim().max(100).optional().default(''),
    limit: z.number().int().min(1).max(20).optional().default(10),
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
    const body = await validateRequestBody(req, StudentSearchSchema);
    const supabase = createUserClient(req);

    // 1. Verify caller is an active NGO representative or student lead
    const { data: member, error: memErr } = await supabase
      .from('project_members')
      .select('role, status')
      .eq('workspace_id', body.workspace_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    if (
      !member ||
      member.status !== 'active' ||
      !['ngo_representative', 'student_lead'].includes(member.role)
    ) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Only active NGO representatives or student leads may search students to invite.',
      );
    }

    const adminClient = createServiceRoleClient();

    // 2. Collect excluded user IDs (active members + open pending/accepted invitations)
    const [{ data: activeMembers }, { data: openInvites }] = await Promise.all([
      adminClient
        .from('project_members')
        .select('user_id')
        .eq('workspace_id', body.workspace_id)
        .eq('status', 'active'),
      adminClient
        .from('workspace_invitations')
        .select('invitee_id')
        .eq('workspace_id', body.workspace_id)
        .in('status', ['pending', 'accepted']),
    ]);

    const excluded = new Set<string>([
      caller.id,
      ...(activeMembers ?? []).map((r) => r.user_id as string),
      ...(openInvites ?? []).map((r) => r.invitee_id as string),
    ]);

    // 3. Query public student discovery fields only
    const { data: students, error: stuErr } = await adminClient
      .from('student_profiles')
      .select(
        'user_id, institution_name, degree, study_year, profiles ( id, display_name, avatar_path )',
      )
      .limit(100);

    if (stuErr) throw new AppError(500, 'DATABASE_ERROR', stuErr.message);

    const q = (body.query ?? '').toLowerCase();
    const results = (students ?? [])
      .filter((s) => !excluded.has(s.user_id as string))
      .map((s) => {
        const prof = s.profiles as unknown as {
          id: string;
          display_name: string;
          avatar_path: string | null;
        } | null;
        return {
          user_id: s.user_id as string,
          display_name: prof?.display_name ?? 'Student',
          avatar_path: prof?.avatar_path ?? null,
          institution: (s.institution_name as string | null) ?? null,
          degree_program: (s.degree as string | null) ?? null,
          academic_year: s.study_year != null ? `Year ${s.study_year}` : null,
        };
      })
      .filter((s) => {
        if (!q) return true;
        return (
          s.display_name.toLowerCase().includes(q) ||
          (s.institution ?? '').toLowerCase().includes(q) ||
          (s.degree_program ?? '').toLowerCase().includes(q)
        );
      })
      .slice(0, body.limit);

    return createSuccessResponse(req, { students: results });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
