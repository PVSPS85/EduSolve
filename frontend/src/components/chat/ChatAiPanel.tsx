import React, { useState, useEffect, useCallback } from 'react';
import { Conversation } from '../../types';
import { aiService, AiChatSummaryResponse } from '../../services/aiService';
import Button from '../ui/Button';
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  X,
  Info,
  HelpCircle,
} from "../ui/icons";

export interface ChatAiPanelProps {
  conversation: Conversation;
  userRole: 'student' | 'ngo';
  onClose: () => void;
  onInsertSuggestedQuestion?: (question: string) => void;
}

export default function ChatAiPanel({
  conversation,
  onClose,
  onInsertSuggestedQuestion,
}: ChatAiPanelProps) {
  const [panelState, setPanelState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [summaryData, setSummaryData] = useState<AiChatSummaryResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [questionInput, setQuestionInput] = useState('');

  const hasMessages = (conversation?.messages?.length ?? 0) > 0;
  const hasEncryptedMessages = (conversation?.messages ?? []).some((m) => m.isEncrypted);
  const [e2eeShareConsented, setE2eeShareConsented] = useState(false);

  const runAnalysis = useCallback(
    async (customQuestion?: string, forceShare = false) => {
      if (!conversation?.id || panelState === 'loading') return;
      if (!hasMessages) {
        setPanelState('idle');
        setSummaryData(null);
        setErrorMessage(null);
        return;
      }
      if (hasEncryptedMessages && !e2eeShareConsented && !forceShare) {
        return;
      }
      setPanelState('loading');
      setErrorMessage(null);
      try {
        const sharedPayload = hasEncryptedMessages
          ? conversation.messages
              .filter((m) => !m.decryptError && m.content)
              .slice(-50)
              .map((m) => ({
                sender_role: (m.senderRole === 'student' ? 'student' : 'ngo_representative') as
                  | 'student'
                  | 'ngo_representative',
                body: m.content,
                sent_at: m.timestamp,
              }))
          : undefined;
        const res = await aiService.summarizeChat(
          conversation.id,
          customQuestion?.trim() || null,
          sharedPayload,
        );
        setSummaryData(res);
        setPanelState('ready');
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to generate AI conversation summary.',
        );
        setPanelState('error');
      }
    },
    [conversation?.id, conversation?.messages, e2eeShareConsented, hasEncryptedMessages, hasMessages, panelState],
  );

  useEffect(() => {
    setPanelState('idle');
    setSummaryData(null);
    setErrorMessage(null);
    setE2eeShareConsented(false);
  }, [conversation?.id]);

  return (
    <aside className="w-80 sm:w-96 bg-white border-l border-[#E5E7EB] flex flex-col justify-between h-full text-left shadow-xs overflow-hidden animate-fadeIn">
      {/* 1. Header */}
      <div className="p-4 sm:p-5 border-b border-[#E5E7EB] bg-[#FAF9F6] space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#14334A] text-white flex items-center justify-center shadow-xs">
              <Sparkles size={18} className="text-[#EDD7AE]" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-[#14334A] leading-tight">
                EduSolve AI Assistant
              </h3>
              <span className="text-[10px] font-semibold text-[#64748B] uppercase tracking-wider block">
                Decision &amp; Project Fit Support
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-[#94A3B8] hover:text-[#14334A] p-1.5 rounded-lg hover:bg-white transition-colors cursor-pointer"
            aria-label="Close AI Assistant Panel"
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-xs text-[#64748B] leading-relaxed">
          Synthesizes discussion context, verified evidence, and open questions for{' '}
          <strong className="text-[#14334A]">{conversation.projectTitle || conversation.title}</strong>.
        </p>

        {/* Optional focus question */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runAnalysis(questionInput);
          }}
          className="flex gap-1.5"
        >
          <input
            type="text"
            placeholder="Ask a specific question about this chat..."
            value={questionInput}
            onChange={(e) => setQuestionInput(e.target.value)}
            className="flex-1 bg-white text-xs text-[#183047] placeholder-[#94A3B8] px-2.5 py-1.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
          />
          <Button
            type="submit"
            variant="outline-subtle"
            size="sm"
            disabled={panelState === 'loading'}
            className="text-[11px] px-2.5"
          >
            Ask
          </Button>
        </form>
      </div>

      {/* 2. Scrollable Analysis Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
        {!hasMessages && panelState !== 'loading' ? (
          <div className="py-10 px-4 text-center space-y-3 bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E5E7EB] text-[#70A1A8] flex items-center justify-center mx-auto shadow-2xs">
              <Info size={18} />
            </div>
            <div className="space-y-1">
              <h4 className="font-bold text-xs text-[#14334A]">
                Nothing to summarize yet
              </h4>
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Send or receive a message in this conversation first, then click Summarize Conversation to generate an AI analysis.
              </p>
            </div>
          </div>
        ) : hasEncryptedMessages && !e2eeShareConsented ? (
          <div className="py-8 px-4 text-center space-y-3 bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E5E7EB] text-[#166534] flex items-center justify-center mx-auto shadow-2xs">
              <AlertTriangle size={18} />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-xs text-[#14334A]">
                End-to-End Encrypted Conversation
              </h4>
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Server-side AI summarization is disabled by default. Sharing decrypted messages with the AI Assistant sends plaintext to the AI provider, so it will no longer be private from that provider.
              </p>
            </div>
            <Button
              type="button"
              variant="outline-subtle"
              size="sm"
              onClick={() => {
                setE2eeShareConsented(true);
                void runAnalysis(questionInput, true);
              }}
              className="mx-auto text-xs"
            >
              Share Decrypted Context &amp; Summarize
            </Button>
          </div>
        ) : panelState === 'idle' && (
          <div className="py-10 px-4 text-center space-y-4 bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E5E7EB] text-[#14334A] flex items-center justify-center mx-auto shadow-2xs">
              <Sparkles size={18} className="text-[#836527]" />
            </div>
            <div className="space-y-1">
              <h4 className="font-bold text-xs text-[#14334A]">
                On-Demand Conversation Summary
              </h4>
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Click below to generate an AI summary, extract key evidence, and surface open questions for this thread.
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => void runAnalysis(questionInput)}
              leftIcon={<Sparkles size={14} />}
              className="mx-auto"
            >
              Summarize Conversation
            </Button>
          </div>
        )}

        {panelState === 'loading' && (
          <div className="py-16 text-center space-y-3">
            <div className="w-8 h-8 border-3 border-[#14334A]/20 border-t-[#14334A] rounded-full animate-spin mx-auto" />
            <h4 className="font-bold text-xs text-[#14334A]">
              Analyzing Conversation &amp; Authorized Context...
            </h4>
            <p className="text-[11px] text-[#64748B] max-w-xs mx-auto">
              Reviewing recent messages and public profile details.
            </p>
          </div>
        )}

        {panelState === 'error' && (
          <div className="p-5 bg-[#FEF2F2] border border-[#FCA5A5] rounded-2xl text-center space-y-3 text-xs text-[#991B1B]">
            <AlertTriangle size={24} className="mx-auto text-[#DC2626]" />
            <h4 className="font-bold">Unable to Generate AI Summary</h4>
            <p className="text-[11px] leading-relaxed">
              {errorMessage || 'Service unavailable. You can retry the synthesis anytime.'}
            </p>
            <Button
              variant="outline-subtle"
              size="sm"
              onClick={() => void runAnalysis(questionInput)}
              className="text-xs"
            >
              Retry Analysis
            </Button>
          </div>
        )}

        {panelState === 'ready' && summaryData && (
          <div className="space-y-4 text-xs">
            {/* Summary */}
            <div className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl p-3.5 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#70A1A8] block">
                Conversation Summary
              </span>
              <p className="text-[#183047] leading-relaxed">{summaryData.summary}</p>
            </div>

            {/* Relevant Evidence */}
            {summaryData.relevant_evidence.length > 0 && (
              <div>
                <h4 className="font-bold uppercase tracking-wider text-[#14334A] text-[11px] mb-2 flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-[#16A34A]" />
                  <span>Relevant Evidence</span>
                </h4>
                <ul className="space-y-1.5 bg-white border border-[#E5E7EB] p-3 rounded-2xl">
                  {summaryData.relevant_evidence.map((item, idx) => (
                    <li key={idx} className="text-[11px] text-[#183047] leading-relaxed flex gap-1.5">
                      <span className="text-[#70A1A8]">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Missing Information */}
            {summaryData.missing_information.length > 0 && (
              <div>
                <h4 className="font-bold uppercase tracking-wider text-[#836527] text-[11px] mb-2 flex items-center gap-1.5">
                  <HelpCircle size={13} className="text-[#836527]" />
                  <span>Missing Information to Clarify</span>
                </h4>
                <ul className="space-y-1.5 bg-[#FAF3E5]/60 border border-[#EDD7AE] p-3 rounded-2xl">
                  {summaryData.missing_information.map((item, idx) => (
                    <li key={idx} className="text-[11px] text-[#836527] leading-relaxed flex gap-1.5">
                      <span>•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Suggested Questions */}
            {summaryData.suggested_questions.length > 0 && (
              <div>
                <h4 className="font-bold uppercase tracking-wider text-[#14334A] text-[11px] mb-2">
                  Suggested Next Questions
                </h4>
                <div className="space-y-2">
                  {summaryData.suggested_questions.map((q, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onInsertSuggestedQuestion?.(q)}
                      className="w-full text-left p-2.5 rounded-xl border border-[#E5E7EB] hover:border-[#70A1A8] hover:bg-[#EBF4F5] transition-all text-[11px] text-[#183047] cursor-pointer block"
                    >
                      <span className="block italic">&ldquo;{q}&rdquo;</span>
                      <span className="text-[10px] text-[#70A1A8] font-semibold mt-1 block">
                        + Insert into message composer
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Footer Disclaimer & Re-analyze */}
      <div className="p-3.5 sm:p-4 border-t border-[#E5E7EB] bg-[#FAF9F6] space-y-2 text-[10px] text-[#64748B]">
        <div className="flex items-start gap-1.5 leading-snug">
          <Info size={13} className="text-[#70A1A8] shrink-0 mt-0.5" />
          <span>
            {summaryData?.disclaimer ||
              'AI-generated assistance may be incomplete. Verify important information and make your own decisions.'}
          </span>
        </div>

        <div className="pt-1 flex items-center justify-between border-t border-[#E5E7EB]/60">
          <button
            type="button"
            disabled={panelState === 'loading'}
            onClick={() => void runAnalysis(questionInput)}
            className="text-[#70A1A8] hover:underline font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw size={11} />
            <span>{panelState === 'idle' ? 'Summarize Conversation' : 'Re-analyze'}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
