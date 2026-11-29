/**
 * Edge Function: ai-project-recommendations
 *
 * Generates personalized project recommendations for authenticated students using
 * their profile competencies, skills, portfolio technologies, preferences, and
 * published project opportunities.
 *
 * Security & Authorization:
 * 1. Authenticates caller via requireAuth(req).
 * 2. Verifies caller is a student in public.student_profiles. Non-students are rejected with 403 Forbidden.
 * 3. Checks availability: if caller is marked 'unavailable', returns an early graceful empty result.
 * 4. Extracts student skills (with evidence_level), portfolio technologies, study year, and preferences.
 * 5. Excludes all private PII (contact email, phone, location address, private docs).
 * 6. Filters candidate published projects:
 *    - Status must be 'published'.
 *    - Organization must be verified with project_posting_enabled.
 *    - Excludes projects the student has dismissed (public.project_dismissals).
 *    - Excludes projects where the student is already an active/invited/joined workspace member (public.project_members / public.project_workspaces).
 *    - Location/work-mode boundary: if project is onsite, student city must match project organization city.
 *    - Up to 25 candidate projects selected.
 * 7. Calls internal FastAPI endpoint '/internal/v1/project-recommendations' via callInternalAiService.
 * 8. Enforces mandatory response validation against AiProjectRecommendationsResponse:
 *    - Guarantees returned recommendations strictly belong to the candidate projects sent to the AI service.
 *    - Preserves deterministic match scores, rankings, fallback indicators, and advisory disclaimers.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z } from '../_shared/validation.ts';
import { callInternalAiService } from '../_shared/aiClient.ts';

// Request schema from frontend
const FrontendRequestSchema = z.object({
  limit: z.number().int().min(1).max(20).default(10),
});

// Response validator matching FastAPI AiProjectRecommendationsResponse
interface ProjectRecommendationItem {
  project_id: string;
  match_score: number;
  match_explanation: string;
  matching_skills: string[];
  missing_skills: string[];
  suitability_reasoning: string;
  limitations_or_concerns: string[];
}

interface AiProjectRecommendationsResponse {
  recommendations: ProjectRecommendationItem[];
  evaluated_projects_count: number;
  is_fallback: boolean;
  disclaimer: string;
}

const DEFAULT_RECOMMENDATION_DISCLAIMER =
  'AI recommendations are advisory suggestions to assist students in discovering opportunities. Students must verify prerequisites and NGOs must independently review applications.';

/**
 * Validates the raw response from the internal AI service and ensures
 * strict referential integrity against candidate project IDs dispatched.
 */
function createAiRecommendationsValidator(
  candidateProjectIds: Set<string>
): (data: unknown) => AiProjectRecommendationsResponse {
  return (data: unknown): AiProjectRecommendationsResponse => {
    if (!data || typeof data !== 'object') {
      throw new Error('Response is not a valid JSON object.');
    }

    const obj = data as Record<string, unknown>;

    if (!Array.isArray(obj.recommendations)) {
      throw new Error("Missing or invalid 'recommendations' array in AI response.");
    }
    if (typeof obj.evaluated_projects_count !== 'number' || obj.evaluated_projects_count < 0) {
      throw new Error("Missing or invalid 'evaluated_projects_count' in AI response.");
    }
    if (typeof obj.is_fallback !== 'boolean') {
      throw new Error("Missing or invalid 'is_fallback' boolean in AI response.");
    }
    if (typeof obj.disclaimer !== 'string') {
      throw new Error("Missing or invalid 'disclaimer' string in AI response.");
    }

    const validatedRecommendations: ProjectRecommendationItem[] = [];

    for (let i = 0; i < obj.recommendations.length; i++) {
      const item = obj.recommendations[i];
      if (!item || typeof item !== 'object') {
        throw new Error(`Recommendation item at index ${i} is not a valid object.`);
      }

      const rec = item as Record<string, unknown>;
      const projectId = typeof rec.project_id === 'string' ? rec.project_id.trim() : '';

      if (!projectId) {
        throw new Error(`Recommendation item at index ${i} is missing 'project_id'.`);
      }

      // Referential integrity check: recommendation MUST be one of the candidate projects sent
      if (!candidateProjectIds.has(projectId)) {
        // Discard recommendations referring to unknown or unsubmitted project IDs
        continue;
      }

      const matchScore = typeof rec.match_score === 'number' ? rec.match_score : -1;
      if (matchScore < 0 || matchScore > 1) {
        throw new Error(`Recommendation item at index ${i} has invalid match_score: ${matchScore}`);
      }

      if (typeof rec.match_explanation !== 'string' || rec.match_explanation.trim().length === 0) {
        throw new Error(`Recommendation item at index ${i} has missing match_explanation.`);
      }

      if (!Array.isArray(rec.matching_skills)) {
        throw new Error(`Recommendation item at index ${i} has invalid matching_skills.`);
      }

      if (!Array.isArray(rec.missing_skills)) {
        throw new Error(`Recommendation item at index ${i} has invalid missing_skills.`);
      }

      if (typeof rec.suitability_reasoning !== 'string') {
        throw new Error(`Recommendation item at index ${i} has invalid suitability_reasoning.`);
      }

      if (!Array.isArray(rec.limitations_or_concerns)) {
        throw new Error(`Recommendation item at index ${i} has invalid limitations_or_concerns.`);
      }

      validatedRecommendations.push({
        project_id: projectId,
        match_score: matchScore,
        match_explanation: rec.match_explanation,
        matching_skills: rec.matching_skills.map(String),
        missing_skills: rec.missing_skills.map(String),
        suitability_reasoning: rec.suitability_reasoning,
        limitations_or_concerns: rec.limitations_or_concerns.map(String),
      });
    }

    return {
      recommendations: validatedRecommendations,
      evaluated_projects_count: obj.evaluated_projects_count,
      is_fallback: obj.is_fallback,
      disclaimer: obj.disclaimer || DEFAULT_RECOMMENDATION_DISCLAIMER,
    };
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
    const limit = body.limit ?? 10;
    const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
    const supabase = createUserClient(req);

    // 1. Verify caller has an active student profile
    const { data: studentProfile, error: profileErr } = await supabase
      .from('student_profiles')
      .select('user_id, study_year, preferred_work_mode, availability, availability_hours_per_week, city')
      .eq('user_id', caller.id)
      .maybeSingle();

    if (profileErr) {
      throw new AppError(500, 'DATABASE_ERROR', `Failed to load student profile: ${profileErr.message}`);
    }

    if (!studentProfile) {
      throw new AppError(403, 'FORBIDDEN', 'Project recommendations are exclusively available to student profiles.');
    }

    // 2. If student availability is 'unavailable', return early with an advisory empty list
    if (studentProfile.availability === 'unavailable') {
      return createSuccessResponse(
        req,
        {
          recommendations: [],
          evaluated_projects_count: 0,
          is_fallback: false,
          disclaimer:
            'Your profile availability is currently set to unavailable. Update your availability settings to receive active project recommendations.',
        },
        200
      );
    }

    // 3. Fetch student skills, portfolio technologies, and exclusions in parallel
    const [skillsRes, portfolioRes, dismissalsRes, workspaceMembershipsRes] = await Promise.all([
      supabase
        .from('student_skills')
        .select('skill_name, proficiency, evidence_level')
        .eq('student_id', caller.id),
      supabase
        .from('student_portfolio_items')
        .select('technologies')
        .eq('student_id', caller.id),
      supabase
        .from('project_dismissals')
        .select('project_id')
        .eq('student_id', caller.id),
      supabase
        .from('project_members')
        .select('workspace_id, project_workspaces!inner(project_id)')
        .eq('user_id', caller.id),
    ]);

    if (skillsRes.error) {
      throw new AppError(500, 'DATABASE_ERROR', `Failed to query student skills: ${skillsRes.error.message}`);
    }
    if (portfolioRes.error) {
      throw new AppError(500, 'DATABASE_ERROR', `Failed to query portfolio items: ${portfolioRes.error.message}`);
    }

    // Aggregate unique portfolio technologies
    const portfolioTechSet = new Set<string>();
    for (const item of portfolioRes.data ?? []) {
      if (Array.isArray(item.technologies)) {
        for (const tech of item.technologies) {
          if (typeof tech === 'string' && tech.trim().length > 0) {
            portfolioTechSet.add(tech.trim());
          }
        }
      }
    }

    // Aggregate excluded project IDs (dismissed projects + active workspace projects)
    const excludedProjectIds = new Set<string>();

    if (dismissalsRes.data) {
      for (const d of dismissalsRes.data) {
        if (d.project_id) {
          excludedProjectIds.add(d.project_id);
        }
      }
    }

    if (workspaceMembershipsRes.data) {
      for (const m of workspaceMembershipsRes.data) {
        // project_workspaces is joined via foreign key
        const pw = m.project_workspaces as unknown as { project_id?: string } | null;
        if (pw?.project_id) {
          excludedProjectIds.add(pw.project_id);
        }
      }
    }

    // 4. Query candidate published projects
    // RLS policy projects_public_or_related_read permits reading published projects of verified NGOs
    const { data: rawProjects, error: projectsErr } = await supabase
      .from('projects')
      .select(`
        id,
        title,
        category,
        short_description,
        required_skills,
        weekly_commitment_hours,
        work_mode,
        duration_weeks,
        constraints,
        organizations!inner (
          city
        )
      `)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(30);

    if (projectsErr) {
      throw new AppError(500, 'DATABASE_ERROR', `Failed to query published projects: ${projectsErr.message}`);
    }

    // 5. Pre-filter candidate projects based on exclusions and location eligibility
    const candidateProjects: Array<{
      id: string;
      title: string;
      category: string;
      short_description: string;
      required_skills: string[];
      weekly_commitment_hours: number | null;
      work_mode: 'remote' | 'onsite' | 'hybrid' | null;
      duration_weeks: number | null;
      constraints: string | null;
    }> = [];

    const candidateProjectIds = new Set<string>();
    const studentCityNorm = (studentProfile.city ?? '').trim().toLowerCase();

    for (const p of rawProjects ?? []) {
      if (!p.id || excludedProjectIds.has(p.id)) {
        continue;
      }

      // Location boundary: If project is onsite, student's city must match organization's city
      const workMode = (p.work_mode as 'remote' | 'onsite' | 'hybrid' | null) ?? null;
      if (workMode === 'onsite') {
        const org = p.organizations as unknown as { city?: string | null } | null;
        const orgCityNorm = (org?.city ?? '').trim().toLowerCase();
        if (!studentCityNorm || !orgCityNorm || studentCityNorm !== orgCityNorm) {
          continue;
        }
      }

      candidateProjects.push({
        id: p.id,
        title: p.title,
        category: p.category,
        short_description: p.short_description,
        required_skills: Array.isArray(p.required_skills) ? p.required_skills : [],
        weekly_commitment_hours:
          typeof p.weekly_commitment_hours === 'number'
            ? p.weekly_commitment_hours
            : p.weekly_commitment_hours
            ? parseFloat(String(p.weekly_commitment_hours))
            : null,
        work_mode: workMode,
        duration_weeks: typeof p.duration_weeks === 'number' ? p.duration_weeks : null,
        constraints: p.constraints ?? null,
      });

      candidateProjectIds.add(p.id);

      if (candidateProjects.length >= 25) {
        break;
      }
    }

    // If no candidate projects exist after filtering, return early
    if (candidateProjects.length === 0) {
      return createSuccessResponse(
        req,
        {
          recommendations: [],
          evaluated_projects_count: 0,
          is_fallback: false,
          disclaimer: DEFAULT_RECOMMENDATION_DISCLAIMER,
        },
        200
      );
    }

    // 6. Map student skills into AiProjectRecommendationsRequest format
    const validEvidenceLevels = new Set(['self_reported', 'portfolio_item', 'experience', 'certification']);
    const validProficiencies = new Set(['beginner', 'intermediate', 'advanced', 'expert']);

    const studentSkills = (skillsRes.data ?? []).map((s) => ({
      skill_name: s.skill_name,
      proficiency: validProficiencies.has(s.proficiency) ? s.proficiency : null,
      evidence_source: validEvidenceLevels.has(s.evidence_level) ? s.evidence_level : 'self_reported',
    }));

    // Construct AI request payload conforming strictly to AiProjectRecommendationsRequest
    const aiPayload = {
      student: {
        skills: studentSkills,
        portfolio_technologies: Array.from(portfolioTechSet),
        interests: [], // Explicit only; never inferred. Defaults to empty list
        weekly_availability_hours:
          typeof studentProfile.availability_hours_per_week === 'number'
            ? studentProfile.availability_hours_per_week
            : null,
        preferred_work_mode:
          studentProfile.preferred_work_mode === 'remote' ||
          studentProfile.preferred_work_mode === 'onsite' ||
          studentProfile.preferred_work_mode === 'hybrid'
            ? studentProfile.preferred_work_mode
            : null,
        study_year:
          typeof studentProfile.study_year === 'number' &&
          studentProfile.study_year >= 1 &&
          studentProfile.study_year <= 12
            ? studentProfile.study_year
            : null,
      },
      candidate_projects: candidateProjects,
      limit,
    };

    // 7. Dispatch to internal AI service with strict response validation
    const aiResponse = await callInternalAiService<AiProjectRecommendationsResponse>({
      endpoint: '/internal/v1/project-recommendations',
      payload: aiPayload,
      requestId,
      validateResponse: createAiRecommendationsValidator(candidateProjectIds),
    });

    return createSuccessResponse(req, aiResponse, 200);
  } catch (err: unknown) {
    return createErrorResponse(req, err);
  }
});
