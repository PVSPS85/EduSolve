/**
 * Edge Function: ai-ngo-profile-summary
 *
 * Generates an advisory intelligence summary of an NGO organization's public profile,
 * focus domains, mission, and past project impact.
 *
 * Security & Authorization:
 * 1. Authenticates caller via requireAuth(req).
 * 2. Fetches public organization records using createUserClient(req) (RLS enforced).
 * 3. Strictly excludes sensitive organization records from private.organization_private_records
 *    (tax registration IDs, bank records, verification uploads).
 * 4. Extracts published past projects summary.
 * 5. Dispatches to internal FastAPI endpoint '/internal/v1/summarize-ngo-profile' via callInternalAiService.
 * 6. Enforces mandatory validation of the response against AiNgoProfileSummaryResponse.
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
  student_interests: z.array(z.string().trim().max(80)).max(20).optional().nullable(),
});

// Response validator matching FastAPI AiNgoProfileSummaryResponse
interface AiNgoProfileSummaryResponse {
  organization_summary: string;
  mission_and_focus: string[];
  verification_analysis: string;
  relevant_evidence: string[];
  alignment_analysis: string[];
  missing_information: string[];
  suggested_questions: string[];
  disclaimer: string;
}

function validateAiNgoProfileSummaryResponse(data: unknown): AiNgoProfileSummaryResponse {
  if (!data || typeof data !== 'object') {
    throw new Error('Response is not a valid JSON object.');
  }

  const obj = data as Record<string, unknown>;

  if (typeof obj.organization_summary !== 'string' || obj.organization_summary.trim().length === 0) {
    throw new Error("Missing or invalid 'organization_summary' string in AI response.");
  }
  if (!Array.isArray(obj.mission_and_focus)) {
    throw new Error("Missing or invalid 'mission_and_focus' array in AI response.");
  }
  if (typeof obj.verification_analysis !== 'string') {
    throw new Error("Missing or invalid 'verification_analysis' string in AI response.");
  }
  if (!Array.isArray(obj.relevant_evidence)) {
    throw new Error("Missing or invalid 'relevant_evidence' array in AI response.");
  }
  if (!Array.isArray(obj.alignment_analysis)) {
    throw new Error("Missing or invalid 'alignment_analysis' array in AI response.");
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
    organization_summary: obj.organization_summary,
    mission_and_focus: obj.mission_and_focus.map(String),
    verification_analysis: obj.verification_analysis,
    relevant_evidence: obj.relevant_evidence.map(String),
    alignment_analysis: obj.alignment_analysis.map(String),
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

    // 1. Fetch public organization attributes (RLS enforced)
    const { data: org, error: orgErr } = await supabase
      .from('organizations')
      .select(`
        id,
        display_name,
        description,
        mission,
        focus_areas,
        city,
        region,
        country,
        website_url,
        public_contact_email,
        verification_status
      `)
      .eq('id', body.organization_id)
      .maybeSingle();

    if (orgErr) throw new AppError(500, 'DATABASE_ERROR', orgErr.message, requestId);
    if (!org) {
      throw new AppError(404, 'NOT_FOUND', 'Organization not found.', requestId);
    }

    // 2. Fetch public projects summary (published/completed)
    const { data: pastProjects } = await supabase
      .from('projects')
      .select('title, category, status')
      .eq('organization_id', body.organization_id)
      .in('status', ['published', 'completed', 'in_progress'])
      .order('created_at', { ascending: false })
      .limit(10);

    const pastProjectsSummary = (pastProjects ?? []).map((p) => ({
      title: p.title,
      category: p.category ?? null,
      status: p.status,
    }));

    // 3. Construct scrubbed OrganizationProfileData
    const organizationPayload = {
      display_name: org.display_name,
      description: org.description ?? null,
      mission: org.mission ?? null,
      focus_areas: Array.isArray(org.focus_areas) ? org.focus_areas : [],
      city: org.city ?? null,
      region: org.region ?? null,
      country: org.country ?? 'India',
      website_url: org.website_url ?? null,
      public_contact_email: org.public_contact_email ?? null,
      verification_status: org.verification_status,
      past_projects_summary: pastProjectsSummary,
    };

    // 4. Build full AiNgoProfileSummaryRequest
    const aiPayload = {
      organization: organizationPayload,
      student_interests: body.student_interests ?? null,
    };

    // 5. Dispatch via shared AI client
    const aiResponse = await callInternalAiService<AiNgoProfileSummaryResponse>({
      endpoint: '/internal/v1/summarize-ngo-profile',
      payload: aiPayload,
      requestId,
      timeoutMs: 30000,
      validateResponse: validateAiNgoProfileSummaryResponse,
    });

    return createSuccessResponse(req, aiResponse);
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
