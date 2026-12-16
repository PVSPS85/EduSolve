import React, { useEffect, useState } from 'react';
import { DailyProgressReport, GithubActivityEvent, WorkspaceUpdate } from '../../types';
import { workspaceService } from '../../services/workspaceService';
import Button from '../ui/Button';
import AlertBanner from '../ui/AlertBanner';
import {
  Activity,
  CheckCircle2,
  Clock,
  ExternalLink,
  RotateCcw,
} from "../ui/icons";

interface WorkspaceGithubTabProps {
  workspaceId: string;
  connected: boolean;
  repository?: string;
  events: GithubActivityEvent[];
  dailyProgress?: DailyProgressReport[];
  updates?: WorkspaceUpdate[];
  onRefreshWorkspace?: () => Promise<void> | void;
}

export default function WorkspaceGithubTab({
  workspaceId,
  connected,
  repository,
  events,
  dailyProgress = [],
  updates = [],
  onRefreshWorkspace,
}: WorkspaceGithubTabProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [repos, setRepos] = useState<
    Array<{
      node_id: string;
      full_name: string;
      html_url: string;
      is_private: boolean;
    }>
  >([]);
  const [selectedRepo, setSelectedRepo] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ghErr = params.get('github_error');
    const ghConn = params.get('github_connected');
    if (ghErr) {
      setError(ghErr);
    } else if (ghConn === '1') {
      setStatusMsg('GitHub authorized! Select a repository below to sync.');
      void handleLoadRepos();
    }
  }, [workspaceId]);

  const handleConnectOAuth = async () => {
    setBusy(true);
    setError(null);
    try {
      const url = await workspaceService.startGithubOAuth(workspaceId);
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start GitHub OAuth.');
      setBusy(false);
    }
  };

  const handleLoadRepos = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await workspaceService.listGithubRepos(workspaceId);
      setRepos(res.repositories);
      if (res.repositories.length > 0) {
        setSelectedRepo(res.repositories[0].full_name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load GitHub repositories.');
    } finally {
      setBusy(false);
    }
  };

  const handleMapAndSync = async () => {
    const repo = repos.find((r) => r.full_name === selectedRepo);
    if (!repo) return;
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await workspaceService.syncGithubRepository({
        workspaceId,
        repositoryNodeId: repo.node_id,
        repositoryFullName: repo.full_name,
        repositoryUrl: repo.html_url,
      });
      setStatusMsg(`Connected ${repo.full_name} and synced ${res.synced_count} events.`);
      setRepos([]);
      await onRefreshWorkspace?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sync repository.');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncNow = async () => {
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await workspaceService.syncGithubRepository({ workspaceId });
      setStatusMsg(`Synced ${res.synced_count} commits, pull requests, and issues.`);
      await onRefreshWorkspace?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sync GitHub events.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      await workspaceService.disconnectGithub(workspaceId);
      setStatusMsg('GitHub disconnected from this workspace.');
      setRepos([]);
      await onRefreshWorkspace?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disconnect GitHub.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 text-left py-6">
      {error && <AlertBanner type="error" message={error} />}
      {statusMsg && <AlertBanner type="success" message={statusMsg} />}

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
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${
              connected
                ? 'bg-[#EBF4F5] text-[#14334A] border-[#70A1A8]/40'
                : 'bg-[#FAF9F6] text-[#64748B] border-[#E5E7EB]'
            }`}
          >
            {connected ? 'Connected' : 'Not Connected'}
          </span>
          {!connected ? (
            <Button
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() => void handleConnectOAuth()}
              className="text-xs"
            >
              {busy ? 'Connecting...' : 'Connect GitHub'}
            </Button>
          ) : (
            <>
              <Button
                variant="outline-subtle"
                size="sm"
                disabled={busy}
                onClick={() => void handleSyncNow()}
                leftIcon={<RotateCcw size={13} />}
                className="text-xs"
              >
                {busy ? 'Syncing...' : 'Sync Now'}
              </Button>
              <Button
                variant="outline-subtle"
                size="sm"
                disabled={busy}
                onClick={() => void handleDisconnect()}
                className="text-xs text-[#B91C1C]"
              >
                Disconnect
              </Button>
            </>
          )}
        </div>
      </div>

      {repos.length > 0 && (
        <div className="bg-white rounded-3xl border border-[#70A1A8]/40 p-5 sm:p-6 shadow-xs space-y-3">
          <h4 className="font-bold text-sm text-[#14334A]">Select Repository to Connect</h4>
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={selectedRepo}
              onChange={(e) => setSelectedRepo(e.target.value)}
              className="flex-1 rounded-xl border border-[#E5E7EB] bg-[#FAF9F6] px-3 py-2 text-xs text-[#14334A]"
            >
              {repos.map((r) => (
                <option key={r.node_id} value={r.full_name}>
                  {r.full_name} {r.is_private ? '(Private)' : '(Public)'}
                </option>
              ))}
            </select>
            <Button
              variant="primary"
              size="sm"
              disabled={busy || !selectedRepo}
              onClick={() => void handleMapAndSync()}
              className="text-xs"
            >
              {busy ? 'Syncing...' : 'Connect & Sync Repository'}
            </Button>
          </div>
        </div>
      )}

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
                    <span className="text-xs font-bold text-[#14334A]">{report.student.name}</span>
                  </div>
                  <span className="text-[11px] text-[#94A3B8]">{report.date}</span>
                </div>
                <p className="text-xs text-[#475569] leading-relaxed">{report.completedToday}</p>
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
