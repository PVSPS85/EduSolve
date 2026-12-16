import React from 'react';
import { AiProblemStructureResponse } from '../../services/aiService';
import { AlertTriangle, CheckCircle2, Clock, Sparkles, Users } from "../ui/icons";
import Button from '../ui/Button';

export interface AiPlanReviewPanelProps {
  proposal: AiProblemStructureResponse;
  desiredCompletionDate?: string;
  onClearAiSuggestions: () => void;
}

export default function AiPlanReviewPanel({
  proposal,
  desiredCompletionDate,
  onClearAiSuggestions,
}: AiPlanReviewPanelProps) {
  const feasibilityStyle = (() => {
    switch (proposal.deadline_feasibility) {
      case 'feasible':
        return {
          label: 'Feasible Timeline',
          cls: 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]',
        };
      case 'tight':
        return {
          label: 'Tight Timeline',
          cls: 'bg-[#FAF3E5] text-[#836527] border-[#EDD7AE]',
        };
      case 'infeasible':
        return {
          label: 'Infeasible Deadline',
          cls: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
        };
      default:
        return {
          label: 'No Deadline Specified',
          cls: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
        };
    }
  })();

  const workModeLabel =
    proposal.recommended_work_mode === 'onsite'
      ? 'In-Person'
      : proposal.recommended_work_mode === 'hybrid'
        ? 'Hybrid'
        : 'Remote';

  return (
    <section
      className="bg-white rounded-3xl border border-[#EDD7AE] p-5 sm:p-6 shadow-xs space-y-5 text-left"
      aria-label="AI Advisory Project Plan"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F1F5F9] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#836527] bg-[#FAF3E5] px-2.5 py-0.5 rounded-full border border-[#EDD7AE]">
              <Sparkles size={13} />
              <span>AI Suggested Plan</span>
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${feasibilityStyle.cls}`}
            >
              <Clock size={12} />
              <span>{feasibilityStyle.label}</span>
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#14334A]">
            Review &amp; Edit AI Recommendations Before Saving
          </h2>
        </div>

        <Button
          type="button"
          variant="outline-subtle"
          size="sm"
          onClick={onClearAiSuggestions}
          className="text-xs shrink-0"
        >
          Reject AI Suggestions
        </Button>
      </div>

      {/* Advisory Summary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl p-3.5 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block">
            Timeline &amp; Effort (AI Estimate)
          </span>
          <p className="font-bold text-[#14334A]">
            ~{proposal.estimated_duration_weeks} weeks · {proposal.estimated_weekly_hours} hrs/week
          </p>
          {desiredCompletionDate && (
            <p className="text-[11px] text-[#475569]">
              Requested deadline: <strong>{desiredCompletionDate}</strong>
            </p>
          )}
          {proposal.deadline_feasibility_notes && (
            <p className="text-[11px] text-[#64748B] leading-relaxed">
              {proposal.deadline_feasibility_notes}
            </p>
          )}
        </div>

        <div className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl p-3.5 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block">
            Team &amp; Roles (AI Suggested)
          </span>
          <p className="font-bold text-[#14334A] flex items-center gap-1.5">
            <Users size={13} className="text-[#70A1A8]" />
            <span>
              {proposal.suggested_team_size_min}–{proposal.suggested_team_size_max} Professionals
            </span>
          </p>
          {proposal.recommended_roles.length > 0 && (
            <p className="text-[11px] text-[#475569]">
              Roles: {proposal.recommended_roles.join(', ')}
            </p>
          )}
        </div>

        <div className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl p-3.5 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block">
            Work Arrangement ({workModeLabel})
          </span>
          <p className="text-[11px] text-[#475569] leading-relaxed">
            {proposal.work_mode_rationale ||
              `Recommended ${workModeLabel.toLowerCase()} collaboration based on your project context.`}
          </p>
        </div>
      </div>

      {/* Solution, Community Impact & Explanation */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        {(proposal.expected_solution || proposal.technical_approach) && (
          <div className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl p-4 space-y-2">
            <h3 className="font-bold text-[#14334A] uppercase tracking-wider text-[11px]">
              Suggested Solution &amp; Approach
            </h3>
            {proposal.expected_solution && (
              <p className="text-[#183047] leading-relaxed">{proposal.expected_solution}</p>
            )}
            {proposal.technical_approach && (
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                <strong>Approach:</strong> {proposal.technical_approach}
              </p>
            )}
          </div>
        )}

        {(proposal.intended_beneficiaries || proposal.expected_social_impact) && (
          <div className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl p-4 space-y-2">
            <h3 className="font-bold text-[#14334A] uppercase tracking-wider text-[11px]">
              Community Impact &amp; Beneficiaries
            </h3>
            {proposal.intended_beneficiaries && (
              <p className="text-[#183047]">
                <strong>Beneficiaries:</strong> {proposal.intended_beneficiaries}
              </p>
            )}
            {proposal.target_population && (
              <p className="text-[11px] text-[#475569]">
                <strong>Target group:</strong> {proposal.target_population}
              </p>
            )}
            {proposal.expected_social_impact && (
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                {proposal.expected_social_impact}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Milestones, Completion Criteria & Clarifications */}
      {(proposal.milestones.length > 0 ||
        proposal.completion_criteria.length > 0 ||
        proposal.assumptions_and_uncertainties.length > 0 ||
        proposal.constraints_to_clarify.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {(proposal.milestones.length > 0 || proposal.completion_criteria.length > 0) && (
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-2">
              <h3 className="font-bold text-[#14334A] flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                <CheckCircle2 size={13} className="text-[#16A34A]" />
                <span>Suggested Milestones &amp; Completion Criteria</span>
              </h3>
              {proposal.milestones.length > 0 && (
                <ul className="space-y-1 text-[#475569]">
                  {proposal.milestones.map((m, idx) => (
                    <li key={idx}>• {m}</li>
                  ))}
                </ul>
              )}
              {proposal.completion_criteria.length > 0 && (
                <ul className="space-y-1 text-[#64748B] pt-1 border-t border-[#F1F5F9]">
                  {proposal.completion_criteria.map((c, idx) => (
                    <li key={idx}>✓ {c}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {(proposal.assumptions_and_uncertainties.length > 0 ||
            proposal.constraints_to_clarify.length > 0 ||
            proposal.risks.length > 0) && (
            <div className="bg-[#FAF3E5]/50 border border-[#EDD7AE] rounded-2xl p-4 space-y-2">
              <h3 className="font-bold text-[#836527] flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                <AlertTriangle size={13} />
                <span>Assumptions, Risks &amp; Items to Clarify</span>
              </h3>
              <ul className="space-y-1 text-[#836527] text-[11px]">
                {[
                  ...proposal.assumptions_and_uncertainties,
                  ...proposal.constraints_to_clarify,
                  ...proposal.risks,
                ]
                  .slice(0, 6)
                  .map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {proposal.recommendation_rationale && (
        <p className="text-xs text-[#475569] bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl p-3 leading-relaxed">
          <strong className="text-[#14334A]">Why AI suggested this plan:</strong>{' '}
          {proposal.recommendation_rationale}
        </p>
      )}

      <p className="text-[11px] text-[#64748B]">
        {proposal.disclaimer} All fields below are editable before saving a draft or publishing.
      </p>
    </section>
  );
}
