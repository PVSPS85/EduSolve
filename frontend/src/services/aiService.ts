import { ApiError, invokeEdgeFunction } from './api';

export interface AiChatSummaryResponse {
  summary: string;
  relevant_evidence: string[];
  missing_information: string[];
  suggested_questions: string[];
  disclaimer: string;
}

export interface AiStudentProfileSummaryResponse {
  profile_summary: string;
  key_skills: string[];
  portfolio_evidence: string[];
  relevant_strengths: string[];
  missing_information: string[];
  suggested_questions: string[];
  disclaimer: string;
}

export interface AiNgoProfileSummaryResponse {
  organization_summary: string;
  mission_and_focus: string[];
  verification_analysis: string;
  relevant_evidence: string[];
  alignment_analysis: string[];
  missing_information: string[];
  suggested_questions: string[];
  disclaimer: string;
}

export interface ProjectRecommendationItem {
  project_id: string;
  match_score: number;
  match_explanation: string;
  matching_skills: string[];
  missing_skills: string[];
  suitability_reasoning: string;
  limitations_or_concerns: string[];
}

export interface AiProjectRecommendationsResponse {
  recommendations: ProjectRecommendationItem[];
  evaluated_projects_count: number;
  is_fallback: boolean;
  disclaimer: string;
}

export interface AiProblemStructureResponse {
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

function formatAiError(err: unknown): Error {
  if (err instanceof ApiError) {
    if (err.status === 429 || err.code === 'RATE_LIMITED') {
      return new Error('AI rate limit reached. Please wait a moment and try again.');
    }
    if (err.status === 504 || err.code === 'UPSTREAM_TIMEOUT' || err.code === 'REQUEST_TIMEOUT') {
      return new Error('AI synthesis timed out. Please try again.');
    }
    if (err.status === 502 || err.status === 503) {
      return new Error('The AI service is temporarily unavailable. Please try again shortly.');
    }
    return new Error(err.message);
  }
  return err instanceof Error ? err : new Error('An unexpected AI error occurred.');
}

function ensureStringArray(val: unknown): string[] {
  return Array.isArray(val) ? val.map((item) => String(item)) : [];
}

export const aiService = {
  async summarizeChat(
    conversationId: string,
    question?: string | null,
    sharedMessages?: Array<{
      sender_role: 'student' | 'ngo_representative';
      body: string;
      sent_at: string;
    }>,
  ): Promise<AiChatSummaryResponse> {
    try {
      const data = await invokeEdgeFunction<
        AiChatSummaryResponse,
        {
          conversation_id: string;
          question?: string | null;
          shared_messages?: Array<{
            sender_role: 'student' | 'ngo_representative';
            body: string;
            sent_at: string;
          }>;
        }
      >(
        'ai-chat-summary',
        {
          conversation_id: conversationId,
          question: question ?? null,
          ...(sharedMessages && sharedMessages.length > 0 ? { shared_messages: sharedMessages } : {}),
        },
        { timeoutMs: 65000 },
      );

      if (!data || typeof data.summary !== 'string' || !data.summary.trim()) {
        throw new Error('Received an empty AI chat summary.');
      }

      return {
        summary: data.summary,
        relevant_evidence: ensureStringArray(data.relevant_evidence),
        missing_information: ensureStringArray(data.missing_information),
        suggested_questions: ensureStringArray(data.suggested_questions),
        disclaimer:
          typeof data.disclaimer === 'string'
            ? data.disclaimer
            : 'AI assistance is advisory only.',
      };
    } catch (err) {
      throw formatAiError(err);
    }
  },

  async summarizeStudentProfile(
    studentId: string,
    targetProjectId?: string | null,
  ): Promise<AiStudentProfileSummaryResponse> {
    try {
      const data = await invokeEdgeFunction<
        AiStudentProfileSummaryResponse,
        { student_id: string; target_project_id?: string | null }
      >(
        'ai-student-profile-summary',
        { student_id: studentId, target_project_id: targetProjectId ?? null },
        { timeoutMs: 65000 },
      );

      if (!data || typeof data.profile_summary !== 'string' || !data.profile_summary.trim()) {
        throw new Error('Received an empty AI student profile summary.');
      }

      return {
        profile_summary: data.profile_summary,
        key_skills: ensureStringArray(data.key_skills),
        portfolio_evidence: ensureStringArray(data.portfolio_evidence),
        relevant_strengths: ensureStringArray(data.relevant_strengths),
        missing_information: ensureStringArray(data.missing_information),
        suggested_questions: ensureStringArray(data.suggested_questions),
        disclaimer:
          typeof data.disclaimer === 'string'
            ? data.disclaimer
            : 'AI assistance is advisory only.',
      };
    } catch (err) {
      throw formatAiError(err);
    }
  },

  async summarizeNgoProfile(
    organizationId: string,
    studentInterests?: string[] | null,
  ): Promise<AiNgoProfileSummaryResponse> {
    try {
      const data = await invokeEdgeFunction<
        AiNgoProfileSummaryResponse,
        { organization_id: string; student_interests?: string[] | null }
      >(
        'ai-ngo-profile-summary',
        { organization_id: organizationId, student_interests: studentInterests ?? null },
        { timeoutMs: 65000 },
      );

      if (
        !data ||
        typeof data.organization_summary !== 'string' ||
        !data.organization_summary.trim()
      ) {
        throw new Error('Received an empty AI organization summary.');
      }

      return {
        organization_summary: data.organization_summary,
        mission_and_focus: ensureStringArray(data.mission_and_focus),
        verification_analysis:
          typeof data.verification_analysis === 'string' ? data.verification_analysis : '',
        relevant_evidence: ensureStringArray(data.relevant_evidence),
        alignment_analysis: ensureStringArray(data.alignment_analysis),
        missing_information: ensureStringArray(data.missing_information),
        suggested_questions: ensureStringArray(data.suggested_questions),
        disclaimer:
          typeof data.disclaimer === 'string'
            ? data.disclaimer
            : 'AI assistance is advisory only.',
      };
    } catch (err) {
      throw formatAiError(err);
    }
  },

  async getProjectRecommendations(limit = 10): Promise<AiProjectRecommendationsResponse> {
    try {
      const data = await invokeEdgeFunction<
        AiProjectRecommendationsResponse,
        { limit: number }
      >('ai-project-recommendations', { limit }, { timeoutMs: 45000 });

      if (!data || !Array.isArray(data.recommendations)) {
        throw new Error('Received malformed project recommendations.');
      }

      return {
        recommendations: data.recommendations,
        evaluated_projects_count:
          typeof data.evaluated_projects_count === 'number' ? data.evaluated_projects_count : 0,
        is_fallback: Boolean(data.is_fallback),
        disclaimer:
          typeof data.disclaimer === 'string'
            ? data.disclaimer
            : 'AI recommendations are advisory suggestions.',
      };
    } catch (err) {
      throw formatAiError(err);
    }
  },

  async structureProblem(
    organizationId: string,
    problemStatement: string,
    options?: {
      desiredCompletionDate?: string;
      additionalContext?: string;
    },
  ): Promise<AiProblemStructureResponse> {
    try {
      const data = await invokeEdgeFunction<
        AiProblemStructureResponse,
        {
          organization_id: string;
          problem_statement: string;
          desired_completion_date?: string | null;
          additional_context?: string | null;
        }
      >(
        'ai-problem-structure',
        {
          organization_id: organizationId,
          problem_statement: problemStatement.trim(),
          desired_completion_date: options?.desiredCompletionDate?.trim() || null,
          additional_context: options?.additionalContext?.trim() || null,
        },
        { timeoutMs: 135000 },
      );

      if (!data || typeof data.suggested_title !== 'string' || !data.suggested_title.trim()) {
        throw new Error('Received an empty AI problem structure.');
      }

      return {
        suggested_title: data.suggested_title,
        short_description:
          typeof data.short_description === 'string' ? data.short_description : '',
        problem_statement_refined:
          typeof data.problem_statement_refined === 'string' ? data.problem_statement_refined : '',
        expected_solution:
          typeof data.expected_solution === 'string' ? data.expected_solution : '',
        technical_approach:
          typeof data.technical_approach === 'string' ? data.technical_approach : '',
        objectives: ensureStringArray(data.objectives),
        required_skills: ensureStringArray(data.required_skills),
        recommended_roles: ensureStringArray(data.recommended_roles),
        suggested_team_size_min:
          typeof data.suggested_team_size_min === 'number' ? data.suggested_team_size_min : 2,
        suggested_team_size_max:
          typeof data.suggested_team_size_max === 'number' ? data.suggested_team_size_max : 4,
        estimated_duration_weeks:
          typeof data.estimated_duration_weeks === 'number' ? data.estimated_duration_weeks : 6,
        estimated_weekly_hours:
          typeof data.estimated_weekly_hours === 'number' ? data.estimated_weekly_hours : 5,
        deadline_feasibility:
          data.deadline_feasibility === 'feasible' ||
          data.deadline_feasibility === 'tight' ||
          data.deadline_feasibility === 'infeasible'
            ? data.deadline_feasibility
            : 'unspecified',
        deadline_feasibility_notes:
          typeof data.deadline_feasibility_notes === 'string' ? data.deadline_feasibility_notes : '',
        recommended_work_mode:
          data.recommended_work_mode === 'remote' ||
          data.recommended_work_mode === 'hybrid' ||
          data.recommended_work_mode === 'onsite'
            ? data.recommended_work_mode
            : 'remote',
        work_mode_rationale:
          typeof data.work_mode_rationale === 'string' ? data.work_mode_rationale : '',
        intended_beneficiaries:
          typeof data.intended_beneficiaries === 'string' ? data.intended_beneficiaries : '',
        target_population:
          typeof data.target_population === 'string' ? data.target_population : '',
        expected_social_impact:
          typeof data.expected_social_impact === 'string' ? data.expected_social_impact : '',
        deliverables: ensureStringArray(data.deliverables),
        milestones: ensureStringArray(data.milestones),
        completion_criteria: ensureStringArray(data.completion_criteria),
        constraints_to_clarify: ensureStringArray(data.constraints_to_clarify),
        risks: ensureStringArray(data.risks),
        recommendation_rationale:
          typeof data.recommendation_rationale === 'string' ? data.recommendation_rationale : '',
        assumptions_and_uncertainties: ensureStringArray(data.assumptions_and_uncertainties),
        disclaimer:
          typeof data.disclaimer === 'string'
            ? data.disclaimer
            : 'AI assistance is an advisory draft.',
      };
    } catch (err) {
      throw formatAiError(err);
    }
  },
};
