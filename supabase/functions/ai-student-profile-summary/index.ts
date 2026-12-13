/**
 * Edge Function: ai-student-profile-summary
 *
 * Generates an advisory intelligence summary of a student's public competencies,
 * portfolio projects, experiences, and certifications.
 *
 * Security & Authorization:
 * 1. Authenticates caller via requireAuth(req).
 * 2. Authorizes access: caller must be either the student themselves (caller.id === student_id)
 *    OR an authorized NGO representative with permission to view the student profile under
 *    the database helper private.can_view_student_profile(student_id).
 * 3. If target_project_id is provided, verifies that the project exists, belongs to caller's NGO,
 *    and the student has applied to it.
 * 4. Extracts student skills, portfolio items, experiences, and certifications.
 * 5. Strips sensitive PII (email, phone, private records).
 * 6. Dispatches to internal FastAPI endpoint '/internal/v1/summarize-student-profile' via callInternalAiService.
 * 7. Enforces mandatory validation of the response against AiStudentProfileSummaryResponse.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';
import { callInternalAiService } from '../_shared/aiClient.ts';

// Request schema from frontend
const FrontendRequestSchema = z.object({
  student_id: CommonSchemas.uuid,
  target_project_id: CommonSchemas.uuid.optional().nullable(),
});

// Response validator matching FastAPI AiStudentProfileSummaryResponse
interface AiStudentProfileSummaryResponse {
  profile_summary: string;
  key_skills: string[];
  portfolio_evidence: string[];
  relevant_strengths: string[];
  missing_information: string[];
  suggested_questions: string[];
  disclaimer: string;
}

function validateAiStudentProfileSummaryResponse(data: unknown): AiStudentProfileSummaryResponse {
  if (!data || typeof data !== 'object') {
    throw new Error('Response is not a valid JSON object.');
  }

  const obj = data as Record<string, unknown>;

  if (typeof obj.profile_summary !== 'string' || obj.profile_summary.trim().length === 0) {
    throw new Error("Missing or invalid 'profile_summary' string in AI response.");
  }
  if (!Array.isArray(obj.key_skills)) {
    throw new Error("Missing or invalid 'key_skills' array in AI response.");
  }
  if (!Array.isArray(obj.portfolio_evidence)) {
    throw new Error("Missing or invalid 'portfolio_evidence' array in AI response.");
  }
  if (!Array.isArray(obj.relevant_strengths)) {
    throw new Error("Missing or invalid 'relevant_strengths' array in AI response.");
  }
  if (!Array.isArray(obj.missing_information)) {
    throw new Error("Missing or invalid 'missing_information' array in AI response.");
  }
  if (!Array.isArray(obj.suggested_questions)) {
    throw new Error("Missing or invalid 'suggested_questions' array in AI response.");
  }
  if (typeof obj.disclaimer !== 'string') {
    throw new Error("Missing or invalid 'disclaimer' string in AI response.");
  }

  return {
    profile_summary: obj.profile_summary,
    key_skills: obj.key_skills.map(String),
    portfolio_evidence: obj.portfolio_evidence.map(String),
    relevant_strengths: obj.relevant_strengths.map(String),
    missing_information: obj.missing_information.map(String),
    suggested_questions: obj.suggested_questions.map(String),
    disclaimer: obj.disclaimer,
  };
}

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, FrontendRequestSchema);
    const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
    const supabase = createUserClient(req);

    const isSelf = caller.id === body.student_id;

    // 1. Authorization check: if not self, verify caller can view student profile under database rules
    if (!isSelf) {
      // Check mutual block first
      const { data: isBlocked } = await supabase
        .from('user_blocks')
        .select('id')
        .or(`and(blocker_id.eq.${caller.id},blocked_user_id.eq.${body.student_id}),and(blocker_id.eq.${body.student_id},blocked_user_id.eq.${caller.id})`)
        .maybeSingle();

      if (isBlocked) {
        throw new AppError(403, 'FORBIDDEN', 'Access to student profile summary is denied due to a user block.', requestId);
      }

      // Query profile through RLS
      const { data: viewableProfile, error: viewErr } = await supabase
        .from('profiles')
        .select('id, visibility')
        .eq('id', body.student_id)
        .maybeSingle();

      if (viewErr) throw new AppError(500, 'DATABASE_ERROR', viewErr.message, requestId);
      if (!viewableProfile) {
        throw new AppError(403, 'FORBIDDEN', 'You do not have permission to access this student profile.', requestId);
      }
    }

    // 2. If target_project_id provided, verify project existence and student/project application relationship
    let targetProjectRequirements: Record<string, unknown> | null = null;
    if (body.target_project_id) {
      // Fetch project
      const { data: project, error: projErr } = await supabase
        .from('projects')
        .select(`
          id,
          organization_id,
          status,
          title,
          short_description,
          required_skills,
          expected_deliverables
        `)
        .eq('id', body.target_project_id)
        .maybeSingle();

      if (projErr) throw new AppError(500, 'DATABASE_ERROR', projErr.message, requestId);
      if (!project) {
        throw new AppError(404, 'NOT_FOUND', 'Target project not found or access denied.', requestId);
      }

      // Verify student has actually applied to or is a member of this project
      const { data: application } = await supabase
        .from('applications')
        .select('id, status')
        .eq('project_id', body.target_project_id)
        .eq('student_id', body.student_id)
        .maybeSingle();

      // If caller is NGO, verify caller belongs to the project's organization
      if (!isSelf) {
        const { data: orgMember } = await supabase
          .from('organization_members')
          .select('role, status')
          .eq('organization_id', project.organization_id)
          .eq('user_id', caller.id)
          .eq('status', 'active')
          .maybeSingle();

        if (!orgMember || !['owner', 'manager', 'representative'].includes(orgMember.role)) {
          throw new AppError(403, 'FORBIDDEN', 'You are not authorized to evaluate applicants for this project.', requestId);
        }

        if (!application || application.status === 'withdrawn') {
          throw new AppError(400, 'BAD_REQUEST', 'Student has no active application for the specified target project.', requestId);
        }
      }

      targetProjectRequirements = {
        title: project.title,
        short_description: project.short_description,
        required_skills: project.required_skills ?? [],
        expected_deliverables: project.expected_deliverables ?? [],
      };
    }

    // 3. Fetch base profile and student profile with related records
    const { data: baseProfile, error: baseErr } = await supabase
      .from('profiles')
      .select('display_name, bio')
      .eq('id', body.student_id)
      .maybeSingle();

    if (baseErr) throw new AppError(500, 'DATABASE_ERROR', baseErr.message, requestId);

    const { data: studentProf, error: profErr } = await supabase
      .from('student_profiles')
      .select(`
        user_id,
        institution_name,
        degree,
        study_year,
        preferred_work_mode,
        availability,
        availability_hours_per_week,
        city,
        country,
        portfolio_url,
        github_url,
        student_skills (
          skill_name,
          proficiency,
          evidence_level
        ),
        student_portfolio_items (
          title,
          description,
          url,
          technologies
        ),
        student_experiences (
          organization_or_project,
          role_title,
          description,
          start_date,
          end_date,
          is_current
        ),
        student_certifications (
          title,
          issuer,
          issue_date,
          credential_url
        )
      `)
      .eq('user_id', body.student_id)
      .maybeSingle();

    if (profErr) throw new AppError(500, 'DATABASE_ERROR', profErr.message, requestId);
    if (!studentProf) {
      throw new AppError(404, 'NOT_FOUND', 'Student profile record not found.', requestId);
    }

    const skills = (studentProf.student_skills as unknown as Record<string, unknown>[] | null) ?? [];
    const portfolioItems = (studentProf.student_portfolio_items as unknown as Record<string, unknown>[] | null) ?? [];
    const experiences = (studentProf.student_experiences as unknown as Record<string, unknown>[] | null) ?? [];
    const certifications = (studentProf.student_certifications as unknown as Record<string, unknown>[] | null) ?? [];

    // 4. Construct scrubbed StudentProfileData (excluding private emails, phones, moderation records)
    const profilePayload = {
      display_name: baseProfile?.display_name ?? 'Student',
      bio: baseProfile?.bio ?? null,
      institution_name: studentProf.institution_name ?? null,
      degree: studentProf.degree ?? null,
      study_year: studentProf.study_year ?? null,
      preferred_work_mode: studentProf.preferred_work_mode ?? null,
      availability: studentProf.availability ?? null,
      availability_hours_per_week: studentProf.availability_hours_per_week ?? null,
      city: studentProf.city ?? null,
      country: studentProf.country ?? 'India',
      portfolio_url: studentProf.portfolio_url ?? null,
      github_url: studentProf.github_url ?? null,
      skills: skills.map((s) => ({
        skill_name: s.skill_name,
        proficiency: s.proficiency ?? null,
        evidence_level: s.evidence_level ?? 'self_reported',
      })),
      portfolio_items: portfolioItems.map((p) => ({
        title: p.title,
        description: p.description ?? null,
        url: p.url ?? null,
        technologies: Array.isArray(p.technologies) ? p.technologies : [],
      })),
      experiences: experiences.map((e) => ({
        organization_or_project: e.organization_or_project,
        role_title: e.role_title,
        description: e.description ?? null,
        start_date: e.start_date ?? null,
        end_date: e.end_date ?? null,
        is_current: Boolean(e.is_current),
      })),
      certifications: certifications.map((c) => ({
        title: c.title,
        issuer: c.issuer,
        issue_date: c.issue_date ?? null,
        credential_url: c.credential_url ?? null,
      })),
    };

    // 5. Build full AiStudentProfileSummaryRequest
    const aiPayload = {
      profile: profilePayload,
      target_project_requirements: targetProjectRequirements,
    };

    // 6. Dispatch via shared AI client
    const aiResponse = await callInternalAiService<AiStudentProfileSummaryResponse>({
      endpoint: '/internal/v1/summarize-student-profile',
      payload: aiPayload,
      requestId,
      timeoutMs: 30000,
      validateResponse: validateAiStudentProfileSummaryResponse,
    });

    return createSuccessResponse(req, aiResponse);
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
