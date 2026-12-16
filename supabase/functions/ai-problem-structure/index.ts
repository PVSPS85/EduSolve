/**
 * Edge Function: ai-problem-structure
 *
 * Generates an advisory AI-structured project proposal for an NGO based on a submitted
 * community problem statement.
 *
 * Security & Authorization:
 * 1. Authenticates caller via requireAuth(req).
 * 2. Uses createUserClient(req) so database interactions adhere to RLS and caller's JWT.
 * 3. Verifies caller is an active 'owner' or 'manager' of the organization specified by organization_id:
 *    - public.organization_members: organization_id, user_id = caller.id, status = 'active', role IN ('owner', 'manager').
 *    - Rejects unauthorized callers (students, non-members, 'representative', 'member', suspended/invited status) with 403 Forbidden.
 * 4. Context Construction:
 *    - Queries public.organizations to fetch only focus_areas.
 *    - Excludes all sensitive organization details (registration_identifier, tax info, bank details,
 *      supporting_document_paths, private records, internal notes).
 * 5. Dispatches request to internal FastAPI endpoint '/internal/v1/problem-structure' via callInternalAiService.
 *    - Payload: { problem_statement, organization_focus_areas }
 *    - Passes correlation request ID and extended timeout (up to 90 seconds) for CrewAI multi-agent synthesis.
 * 6. Mandatory response validator strictly matching AiProblemStructureResponse:
 *    - suggested_title (string, max 200 chars)
 *    - short_description (string, max 2000 chars)
 *    - objectives (array of strings, max 10)
 *    - required_skills (array of strings, max 20)
 *    - deliverables (array of strings, max 15)
 *    - constraints_to_clarify (array of strings, max 15)
 *    - risks (array of strings, max 15)
 *    - disclaimer (string)
 * 7. Advisory nature: Never automatically creates, publishes, or modifies projects in the database.
 * 8. Returns standardized SuccessResponse / ErrorEnvelope.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';
import { callInternalAiService } from '../_shared/aiClient.ts';

// Request schema from frontend
const FrontendRequestSchema = z.object({
  organization_id: CommonSchemas.uuid,
  problem_statement: z
    .string()
    .trim()
    .min(20, 'Problem statement must be at least 20 characters.')
    .max(10000, 'Problem statement cannot exceed 10,000 characters.'),
  desired_completion_date: z.string().trim().max(40).optional().nullable(),
  additional_context: z.string().trim().max(3000).optional().nullable(),
});

// Response structure matching FastAPI AiProblemStructureResponse
interface AiProblemStructureResponse {
  suggested_title: string;
  short_description: string;
  problem_statement_refined: string;
  expected_solution: string;
  technical_approach: string;
  objectives: string[];
  required_skills: string[];
  recommended_roles: string[];
  suggested_team_size_min: number;
  suggested_team_size_max: number;
  estimated_duration_weeks: number;
  estimated_weekly_hours: number;
  deadline_feasibility: 'feasible' | 'tight' | 'infeasible' | 'unspecified';
  deadline_feasibility_notes: string;
  recommended_work_mode: 'remote' | 'hybrid' | 'onsite';
  work_mode_rationale: string;
  intended_beneficiaries: string;
  target_population: string;
  expected_social_impact: string;
  deliverables: string[];
  milestones: string[];
  completion_criteria: string[];
  constraints_to_clarify: string[];
  risks: string[];
  recommendation_rationale: string;
  assumptions_and_uncertainties: string[];
  disclaimer: string;
}

const DEFAULT_ADVISORY_DISCLAIMER =
  'AI assistance is an advisory draft. Organization representatives must review, edit, and approve all estimates, deliverables, and requirements before publishing.';

function asStringArray(value: unknown, maxItems: number): string[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, maxItems).map((s) => String(s).trim()).filter(Boolean);
}

function asBoundedInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Validates that raw data returned by internal AI service conforms to AiProblemStructureResponse.
 */
function validateAiProblemStructureResponse(data: unknown): AiProblemStructureResponse {
  if (!data || typeof data !== 'object') {
    throw new Error('AI service response is not a valid JSON object.');
  }

  const obj = data as Record<string, unknown>;

  if (typeof obj.suggested_title !== 'string' || obj.suggested_title.trim().length === 0) {
    throw new Error("Missing or invalid 'suggested_title' string in AI response.");
  }
  if (obj.suggested_title.length > 200) {
    throw new Error("'suggested_title' exceeds 200 character limit.");
  }

  if (typeof obj.short_description !== 'string' || obj.short_description.trim().length === 0) {
    throw new Error("Missing or invalid 'short_description' string in AI response.");
  }
  if (obj.short_description.length > 2000) {
    throw new Error("'short_description' exceeds 2000 character limit.");
  }

  if (!Array.isArray(obj.objectives)) {
    throw new Error("Missing or invalid 'objectives' array in AI response.");
  }
  if (obj.objectives.length > 10) {
    throw new Error("'objectives' array exceeds maximum permitted items (10).");
  }

  if (!Array.isArray(obj.required_skills)) {
    throw new Error("Missing or invalid 'required_skills' array in AI response.");
  }
  if (obj.required_skills.length > 20) {
    throw new Error("'required_skills' array exceeds maximum permitted items (20).");
  }

  if (!Array.isArray(obj.deliverables)) {
    throw new Error("Missing or invalid 'deliverables' array in AI response.");
  }
  if (obj.deliverables.length > 15) {
    throw new Error("'deliverables' array exceeds maximum permitted items (15).");
  }

  if (!Array.isArray(obj.constraints_to_clarify)) {
    throw new Error("Missing or invalid 'constraints_to_clarify' array in AI response.");
  }
  if (obj.constraints_to_clarify.length > 15) {
    throw new Error("'constraints_to_clarify' array exceeds maximum permitted items (15).");
  }

  if (!Array.isArray(obj.risks)) {
    throw new Error("Missing or invalid 'risks' array in AI response.");
  }
  if (obj.risks.length > 15) {
    throw new Error("'risks' array exceeds maximum permitted items (15).");
  }

  if (typeof obj.disclaimer !== 'string' || obj.disclaimer.trim().length === 0) {
    throw new Error("Missing or invalid 'disclaimer' string in AI response.");
  }

  const teamMin = asBoundedInt(obj.suggested_team_size_min, 2, 1, 20);
  const teamMax = Math.max(teamMin, asBoundedInt(obj.suggested_team_size_max, 4, 1, 20));
  const feasibilityRaw = typeof obj.deadline_feasibility === 'string' ? obj.deadline_feasibility : 'unspecified';
  const deadline_feasibility: AiProblemStructureResponse['deadline_feasibility'] =
    feasibilityRaw === 'feasible' ||
    feasibilityRaw === 'tight' ||
    feasibilityRaw === 'infeasible' ||
    feasibilityRaw === 'unspecified'
      ? feasibilityRaw
      : 'unspecified';
  const workModeRaw = typeof obj.recommended_work_mode === 'string' ? obj.recommended_work_mode : 'remote';
  const recommended_work_mode: AiProblemStructureResponse['recommended_work_mode'] =
    workModeRaw === 'remote' || workModeRaw === 'hybrid' || workModeRaw === 'onsite'
      ? workModeRaw
      : 'remote';

  return {
    suggested_title: obj.suggested_title.trim(),
    short_description: obj.short_description.trim(),
    problem_statement_refined:
      typeof obj.problem_statement_refined === 'string' ? obj.problem_statement_refined.trim() : '',
    expected_solution: typeof obj.expected_solution === 'string' ? obj.expected_solution.trim() : '',
    technical_approach: typeof obj.technical_approach === 'string' ? obj.technical_approach.trim() : '',
    objectives: asStringArray(obj.objectives, 10),
    required_skills: asStringArray(obj.required_skills, 20),
    recommended_roles: asStringArray(obj.recommended_roles, 10),
    suggested_team_size_min: teamMin,
    suggested_team_size_max: teamMax,
    estimated_duration_weeks: asBoundedInt(obj.estimated_duration_weeks, 6, 1, 52),
    estimated_weekly_hours: asBoundedInt(obj.estimated_weekly_hours, 5, 1, 40),
    deadline_feasibility,
    deadline_feasibility_notes:
      typeof obj.deadline_feasibility_notes === 'string' ? obj.deadline_feasibility_notes.trim() : '',
    recommended_work_mode,
    work_mode_rationale: typeof obj.work_mode_rationale === 'string' ? obj.work_mode_rationale.trim() : '',
    intended_beneficiaries:
      typeof obj.intended_beneficiaries === 'string' ? obj.intended_beneficiaries.trim() : '',
    target_population: typeof obj.target_population === 'string' ? obj.target_population.trim() : '',
    expected_social_impact:
      typeof obj.expected_social_impact === 'string' ? obj.expected_social_impact.trim() : '',
    deliverables: asStringArray(obj.deliverables, 15),
    milestones: asStringArray(obj.milestones, 10),
    completion_criteria: asStringArray(obj.completion_criteria, 10),
    constraints_to_clarify: asStringArray(obj.constraints_to_clarify, 15),
    risks: asStringArray(obj.risks, 15),
    recommendation_rationale:
      typeof obj.recommendation_rationale === 'string' ? obj.recommendation_rationale.trim() : '',
    assumptions_and_uncertainties: asStringArray(obj.assumptions_and_uncertainties, 15),
    disclaimer: obj.disclaimer.trim() || DEFAULT_ADVISORY_DISCLAIMER,
  };
}

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    // 1. Authenticate caller
    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, FrontendRequestSchema);
    const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
    const supabase = createUserClient(req);

    // 2. Authorize caller: must be an active 'owner' or 'manager' of the organization
    const { data: memberRecord, error: memberErr } = await supabase
      .from('organization_members')
      .select('role, status')
      .eq('organization_id', body.organization_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memberErr) {
      throw new AppError(
        500,
        'DATABASE_ERROR',
        `Failed to verify organization membership: ${memberErr.message}`,
        requestId
      );
    }

    if (!memberRecord) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'You do not belong to this organization.',
        requestId
      );
    }

    if (memberRecord.status !== 'active') {
      throw new AppError(
        403,
        'FORBIDDEN',
        `Your organization membership is ${memberRecord.status}. Only active members may structure problems.`,
        requestId
      );
    }

    const authorizedRoles = new Set(['owner', 'manager']);
    if (!authorizedRoles.has(memberRecord.role)) {
      throw new AppError(
        403,
        'FORBIDDEN',
        `Role '${memberRecord.role}' is not authorized to structure problems. Only organization owners and managers are permitted.`,
        requestId
      );
    }

    // 3. Query organization public context (focus_areas only; exclude all sensitive records/PII)
    const { data: orgData, error: orgErr } = await supabase
      .from('organizations')
      .select('focus_areas')
      .eq('id', body.organization_id)
      .maybeSingle();

    if (orgErr) {
      throw new AppError(
        500,
        'DATABASE_ERROR',
        `Failed to retrieve organization information: ${orgErr.message}`,
        requestId
      );
    }

    if (!orgData) {
      throw new AppError(
        404,
        'NOT_FOUND',
        'Organization not found.',
        requestId
      );
    }

    const focusAreas = Array.isArray(orgData.focus_areas)
      ? orgData.focus_areas.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
      : [];

    // 4. Construct strictly conforming AI payload
    const aiPayload: Record<string, unknown> = {
      problem_statement: body.problem_statement,
      organization_focus_areas: focusAreas,
    };
    if (body.desired_completion_date) {
      aiPayload.desired_completion_date = body.desired_completion_date;
    }
    if (body.additional_context) {
      aiPayload.additional_context = body.additional_context;
    }

    // 5. Call internal AI service
    // CrewAI multi-agent problem scoping (3 sequential agents + 1 synthesis) takes ~90-100s
    const aiResponse = await callInternalAiService<AiProblemStructureResponse>({
      endpoint: '/internal/v1/problem-structure',
      payload: aiPayload,
      requestId,
      timeoutMs: 130000,
      validateResponse: validateAiProblemStructureResponse,
    });

    return createSuccessResponse(req, aiResponse, 200);
  } catch (err: unknown) {
    return createErrorResponse(req, err);
  }
});
