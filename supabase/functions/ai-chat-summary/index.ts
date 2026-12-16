/**
 * Edge Function: ai-chat-summary
 *
 * Generates an advisory AI summary of a conversation between a student and an NGO representative.
 *
 * Security & Authorization:
 * 1. Authenticates caller via requireAuth(req).
 * 2. Verifies active conversation membership in public.conversation_members.
 * 3. Derives caller viewer_role ('student' or 'ngo_representative') from database records.
 * 4. Resolves the counterpart participant and extracts pre-authorized public profile context.
 * 5. Fetches recent messages (max 50, strictly excluding soft-deleted messages where deleted_at IS NOT NULL).
 * 6. Dispatches to internal FastAPI endpoint '/internal/v1/chat-summary' via callInternalAiService.
 * 7. Enforces mandatory validation of the response against AiChatSummaryResponse structure.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';
import { callInternalAiService } from '../_shared/aiClient.ts';

// Request schema from frontend
const FrontendRequestSchema = z.object({
  conversation_id: CommonSchemas.uuid,
  question: z.string().trim().max(1000).optional().nullable(),
  shared_messages: z
    .array(
      z.object({
        sender_role: z.enum(['student', 'ngo_representative']),
        body: z.string().max(4000),
        sent_at: z.string(),
      }),
    )
    .max(50)
    .optional(),
});

// Response validator matching FastAPI AiChatSummaryResponse
interface AiChatSummaryResponse {
  summary: string;
  relevant_evidence: string[];
  missing_information: string[];
  suggested_questions: string[];
  disclaimer: string;
}

function validateAiChatSummaryResponse(data: unknown): AiChatSummaryResponse {
  if (!data || typeof data !== 'object') {
    throw new Error('Response is not a valid JSON object.');
  }

  const obj = data as Record<string, unknown>;

  if (typeof obj.summary !== 'string' || obj.summary.trim().length === 0) {
    throw new Error("Missing or invalid 'summary' string in AI response.");
  }
  if (!Array.isArray(obj.relevant_evidence)) {
    throw new Error("Missing or invalid 'relevant_evidence' array in AI response.");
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
    summary: obj.summary,
    relevant_evidence: obj.relevant_evidence.map(String),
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

    // 1. Verify caller active membership in this conversation
    const { data: callerMember, error: memErr } = await supabase
      .from('conversation_members')
      .select('id, status')
      .eq('conversation_id', body.conversation_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) throw new AppError(500, 'DATABASE_ERROR', memErr.message, requestId);
    if (!callerMember || callerMember.status !== 'active') {
      throw new AppError(403, 'FORBIDDEN', 'You are not an active member of this conversation.', requestId);
    }

    // 2. Fetch conversation details with joined project and organization
    const { data: conv, error: convErr } = await supabase
      .from('conversations')
      .select(`
        id,
        type,
        project_id,
        organization_id,
        student_id,
        created_by,
        projects (
          id,
          title,
          short_description,
          problem_statement,
          category,
          required_skills,
          expected_deliverables,
          weekly_commitment_hours,
          duration_weeks,
          work_mode,
          constraints
        ),
        organizations (
          id,
          display_name,
          mission,
          focus_areas,
          verification_status
        )
      `)
      .eq('id', body.conversation_id)
      .maybeSingle();

    if (convErr) throw new AppError(500, 'DATABASE_ERROR', convErr.message, requestId);
    if (!conv) throw new AppError(404, 'NOT_FOUND', 'Conversation not found.', requestId);

    const projectData = conv.projects as unknown as Record<string, unknown> | null;
    const orgData = conv.organizations as unknown as Record<string, unknown> | null;

    if (!projectData) {
      throw new AppError(404, 'NOT_FOUND', 'Associated project record not found.', requestId);
    }

    // 3. Determine viewer role and counterpart participant ID
    let viewerRole: 'student' | 'ngo_representative';
    let otherPartyProfile: Record<string, unknown>;

    if (conv.type === 'direct') {
      const isStudentCaller = conv.student_id === caller.id;
      viewerRole = isStudentCaller ? 'student' : 'ngo_representative';
      const counterpartId = isStudentCaller ? conv.created_by : conv.student_id;

      if (!counterpartId) {
        throw new AppError(400, 'BAD_REQUEST', 'Cannot summarize conversation without an identifiable participant.', requestId);
      }

      // Mutual block safety check
      const { data: isBlocked } = await supabase
        .from('user_blocks')
        .select('id')
        .or(`and(blocker_id.eq.${caller.id},blocked_user_id.eq.${counterpartId}),and(blocker_id.eq.${counterpartId},blocked_user_id.eq.${caller.id})`)
        .maybeSingle();

      if (isBlocked) {
        throw new AppError(403, 'FORBIDDEN', 'Access to conversation summary is restricted due to a user block.', requestId);
      }

      if (isStudentCaller) {
        // Counterpart is NGO representative: supply public organization data
        otherPartyProfile = {
          display_name: orgData?.display_name ?? 'Organization Representative',
          bio: null,
          organization_name: orgData?.display_name ?? null,
          mission: orgData?.mission ?? null,
          focus_areas: orgData?.focus_areas ?? [],
          verification_status: orgData?.verification_status ?? null,
        };
      } else {
        // Counterpart is Student: fetch public student profile & skills
        const { data: studentProf } = await supabase
          .from('student_profiles')
          .select(`
            institution_name,
            degree,
            study_year,
            profiles:user_id (
              display_name,
              bio
            ),
            student_skills (
              skill_name
            ),
            student_portfolio_items (
              title,
              description,
              technologies
            )
          `)
          .eq('user_id', counterpartId)
          .maybeSingle();

        const baseProfile = studentProf?.profiles as unknown as { display_name?: string; bio?: string } | null;
        const skillsList = (studentProf?.student_skills as unknown as { skill_name: string }[] | null) ?? [];
        const portfolioList = (studentProf?.student_portfolio_items as unknown as Record<string, unknown>[] | null) ?? [];

        otherPartyProfile = {
          display_name: baseProfile?.display_name ?? 'Student Applicant',
          bio: baseProfile?.bio ?? null,
          institution_name: studentProf?.institution_name ?? null,
          degree: studentProf?.degree ?? null,
          study_year: studentProf?.study_year ?? null,
          skills: skillsList.map((s) => s.skill_name),
          portfolio_items: portfolioList,
        };
      }
    } else {
      // Type is 'project_group'
      // Check if caller is an organization representative
      const { data: orgMember } = await supabase
        .from('organization_members')
        .select('id')
        .eq('organization_id', conv.organization_id)
        .eq('user_id', caller.id)
        .eq('status', 'active')
        .maybeSingle();

      viewerRole = orgMember ? 'ngo_representative' : 'student';

      // For project groups, otherPartyProfile represents the team/workspace context
      otherPartyProfile = {
        display_name: `${projectData.title} Team`,
        bio: `Project group collaboration space for ${projectData.title}.`,
        organization_name: orgData?.display_name ?? null,
        mission: orgData?.mission ?? null,
        focus_areas: orgData?.focus_areas ?? [],
        verification_status: orgData?.verification_status ?? null,
      };
    }

    // 5. Fetch recent messages (chronological, max 50, excluding soft-deleted & never reading E2EE ciphertext)
    const { data: rawMessages } = await supabase
      .from('messages')
      .select('sender_id, body, message_type, encryption_version, created_at')
      .eq('conversation_id', body.conversation_id)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(50);

    const hasEncryptedMessages = (rawMessages ?? []).some((m) => Boolean(m.encryption_version));
    if (hasEncryptedMessages && (!body.shared_messages || body.shared_messages.length === 0)) {
      throw new AppError(
        422,
        'E2EE_PROTECTED',
        'This conversation is end-to-end encrypted. Server-side AI summarization is disabled unless you explicitly choose to share decrypted context.',
        requestId,
      );
    }

    const recentMessages =
      body.shared_messages && body.shared_messages.length > 0
        ? body.shared_messages
        : (rawMessages ?? [])
            .filter((m) => !m.encryption_version)
            .reverse()
            .map((m) => ({
              sender_role: m.sender_id === conv.student_id ? 'student' : 'ngo_representative',
              body: m.body ?? `[${m.message_type}]`,
              sent_at: m.created_at,
            }));

    // 6. Build the exact AiChatSummaryRequest payload
    const aiPayload = {
      viewer_role: viewerRole,
      project: {
        id: projectData.id,
        title: projectData.title,
        problem_statement: projectData.problem_statement,
        category: projectData.category ?? null,
        short_description: projectData.short_description ?? null,
        required_skills: projectData.required_skills ?? [],
        expected_deliverables: projectData.expected_deliverables ?? [],
        weekly_commitment_hours: projectData.weekly_commitment_hours ?? null,
        duration_weeks: projectData.duration_weeks ?? null,
        work_mode: projectData.work_mode ?? null,
        constraints: projectData.constraints ?? null,
      },
      other_party_profile: otherPartyProfile,
      recent_messages: recentMessages,
      question: body.question ?? null,
    };

    // 7. Dispatch via shared AI client
    const aiResponse = await callInternalAiService<AiChatSummaryResponse>({
      endpoint: '/internal/v1/chat-summary',
      payload: aiPayload,
      requestId,
      timeoutMs: 60000,
      validateResponse: validateAiChatSummaryResponse,
    });

    return createSuccessResponse(req, aiResponse);
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
