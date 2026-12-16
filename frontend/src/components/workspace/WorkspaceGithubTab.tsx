import React from 'react';
import { DailyProgressReport, GithubActivityEvent, WorkspaceUpdate } from '../../types';
import {
  Activity,
  CheckCircle2,
  Clock,
  ExternalLink,
} from "../ui/icons";

interface WorkspaceGithubTabProps {
  connected: boolean;
  repository?: string;
  events: GithubActivityEvent[];
  dailyProgress?: DailyProgressReport[];
  updates?: WorkspaceUpdate[];
  onConnect?: () => void;
}

export default function WorkspaceGithubTab({
  connected,
  repository,
  events,
  dailyProgress = [],
  updates = [],
}: WorkspaceGithubTabProps) {
  return (
    <div className="space-y-6 text-left py-6">
      <div className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row gap-4 items-stretch sm:items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Activity size={17} className="text-[#70A1A8]" />
            <h3 className="font-bold text-sm text-[#14334A] uppercase tracking-wider">
              GitHub Activities
            </h3>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            GitHub commits, pull requests, issues, code contributions, daily progress updates, and project activity timeline.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border self-start sm:self-center ${
            connected
              ? 'bg-[#EBF4F5] text-[#14334A] border-[#70A1A8]/40'
              : 'bg-[#FAF9F6] text-[#64748B] border-[#E5E7EB]'
          }`}
        >
          {connected ? 'Connected' : 'Not Connected'}
        </span>
      </div>

      {!connected || events.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-[#C8B294] p-10 text-center">
          <ExternalLink size={30} className="text-[#70A1A8] mx-auto mb-3" />
          <h4 className="font-bold text-sm text-[#14334A]">
            {connected ? 'No repository events synced yet' : 'GitHub integration is not connected'}
          </h4>
          <p className="text-xs text-[#64748B] mt-1 max-w-lg mx-auto">
            {connected
              ? 'Commits, pull requests, and issues will appear here once repository webhooks deliver events.'
              : 'GitHub OAuth synchronization is not configured in this environment. Daily progress updates and project activity remain available below.'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-7 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F1F5F9]">
            <div className="flex items-center gap-2 text-xs text-[#14334A]">
              <CheckCircle2 size={15} className="text-[#70A1A8]" />
              <strong>{repository}</strong>
            </div>
            <span className="text-[10px] text-[#94A3B8]">Synced repository events</span>
          </div>
          <div className="space-y-3">
            {events.map((event) => (
              <article
                key={event.id}
                className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl p-4 text-xs"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <strong className="text-[#14334A]">{event.type}</strong>
                  <span className="text-[10px] text-[#94A3B8]">{event.timestamp}</span>
                </div>
                <p className="text-[#64748B] mt-1 leading-relaxed">{event.description}</p>
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <span className="text-[10px] font-semibold text-[#836527]">
                    {event.contributor}
                  </span>
                  {event.relatedTask && (
                    <span className="text-[10px] bg-white border border-[#E5E7EB] rounded-lg px-2 py-0.5">
                      {event.relatedTask}
                    </span>
                  )}
                  <a
                    href={event.repositoryUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-[#14334A]"
                  >
                    Repository link <ExternalLink size={11} />
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Daily Progress Updates */}
      <div className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
          <div className="flex items-center gap-2">
            <Clock size={16} className="text-[#70A1A8]" />
            <h4 className="font-bold text-sm text-[#14334A]">Daily Progress Updates</h4>
          </div>
          <span className="text-xs font-semibold text-[#64748B]">
            {dailyProgress.length} {dailyProgress.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {dailyProgress.length === 0 ? (
          <p className="text-xs text-[#64748B] py-4 text-center">
            No daily progress updates submitted yet.
          </p>
        ) : (
          <div className="space-y-3">
            {dailyProgress.map((report) => (
              <article
                key={report.id}
                className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#EBF4F5] text-[#14334A] border border-[#70A1A8]/30">
                      Daily Update
                    </span>
                    <span className="text-xs font-bold text-[#14334A]">{report.author}</span>
                  </div>
                  <span className="text-[11px] text-[#94A3B8]">{report.date}</span>
                </div>
                <p className="text-xs text-[#475569] leading-relaxed">{report.summary}</p>
                {report.nextSteps && (
                  <p className="text-[11px] text-[#64748B]">
                    <span className="font-semibold text-[#14334A]">Next:</span> {report.nextSteps}
                  </p>
                )}
                {report.blockers && (
                  <p className="text-[11px] text-[#B91C1C]">
                    <span className="font-semibold">Blocker:</span> {report.blockers}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Project Activity Timeline */}
      <div className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
          <div className="flex items-center gap-2">
            <Activity size={16} className="text-[#70A1A8]" />
            <h4 className="font-bold text-sm text-[#14334A]">Project Activity Timeline</h4>
          </div>
          <span className="text-xs font-semibold text-[#64748B]">
            {updates.length} {updates.length === 1 ? 'event' : 'events'}
          </span>
        </div>

        {updates.length === 0 ? (
          <p className="text-xs text-[#64748B] py-4 text-center">
            No workspace activity recorded yet.
          </p>
        ) : (
          <div className="space-y-3">
            {updates.map((item) => (
              <article
                key={item.id}
                className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB] space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#14334A]">{item.author.name}</span>
                  <span className="text-[11px] text-[#94A3B8]">{item.timestamp}</span>
                </div>
                <p className="text-xs text-[#475569] leading-relaxed">{item.content}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
