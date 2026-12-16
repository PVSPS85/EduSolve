import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createServiceRoleClient, createUserClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';
import { getValidWorkspaceGithubToken, requireWorkspaceMember } from '../_shared/githubClient.ts';

const SyncSchema = z.object({
  workspace_id: CommonSchemas.uuid,
  repository_node_id: z.string().min(1).max(200).optional(),
  repository_full_name: z.string().regex(/^[^/\s]+\/[^/\s]+$/).optional(),
  repository_url: z.string().url().max(500).optional(),
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, SyncSchema);
    const supabase = createUserClient(req);
    await requireWorkspaceMember(supabase, body.workspace_id, caller.id);

    const adminClient = createServiceRoleClient();
    const { accessToken } = await getValidWorkspaceGithubToken(adminClient, body.workspace_id);

    // 1. Upsert repository mapping if selecting/changing repository
    if (body.repository_full_name && body.repository_node_id && body.repository_url) {
      const { error: repoErr } = await adminClient
        .from('github_repositories')
        .upsert(
          {
            workspace_id: body.workspace_id,
            repository_node_id: body.repository_node_id,
            repository_full_name: body.repository_full_name,
            repository_url: body.repository_url,
            connected_by: caller.id,
            connection_status: 'connected',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'workspace_id' },
        );
      if (repoErr) throw new AppError(400, 'BAD_REQUEST', repoErr.message);
    }

    const { data: repoRow, error: fetchRepoErr } = await adminClient
      .from('github_repositories')
      .select('*')
      .eq('workspace_id', body.workspace_id)
      .maybeSingle();

    if (fetchRepoErr) throw new AppError(500, 'DATABASE_ERROR', fetchRepoErr.message);
    if (!repoRow || repoRow.connection_status !== 'connected') {
      throw new AppError(400, 'BAD_REQUEST', 'No connected repository mapped to this workspace.');
    }

    const ghHeaders = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${accessToken}`,
      'User-Agent': 'EduSolve-Local',
    };
    const baseRepoUrl = `https://api.github.com/repos/${repoRow.repository_full_name}`;

    const [commitsRes, pullsRes, issuesRes] = await Promise.all([
      fetch(`${baseRepoUrl}/commits?per_page=10`, { headers: ghHeaders }),
      fetch(`${baseRepoUrl}/pulls?state=all&per_page=10`, { headers: ghHeaders }),
      fetch(`${baseRepoUrl}/issues?state=all&per_page=10`, { headers: ghHeaders }),
    ]);

    const eventsToUpsert: Array<{
      repository_id: string;
      provider_delivery_id: string;
      event_type: string;
      actor_login: string | null;
      event_title: string;
      event_url: string | null;
      occurred_at: string | null;
    }> = [];

    if (commitsRes.ok) {
      const commits = (await commitsRes.json()) as Array<{
        sha: string;
        html_url: string;
        commit: { message: string; author?: { name?: string; date?: string } };
        author?: { login?: string } | null;
      }>;
      for (const c of commits) {
        eventsToUpsert.push({
          repository_id: repoRow.id,
          provider_delivery_id: `commit:${c.sha}`,
          event_type: 'commit',
          actor_login: c.author?.login ?? c.commit?.author?.name ?? null,
          event_title: c.commit?.message?.split('\n')[0] || c.sha.slice(0, 7),
          event_url: c.html_url,
          occurred_at: c.commit?.author?.date ?? null,
        });
      }
    }

    if (pullsRes.ok) {
      const pulls = (await pullsRes.json()) as Array<{
        id: number;
        number: number;
        title: string;
        state: string;
        html_url: string;
        updated_at: string;
        user?: { login?: string } | null;
      }>;
      for (const p of pulls) {
        eventsToUpsert.push({
          repository_id: repoRow.id,
          provider_delivery_id: `pr:${p.id}`,
          event_type: 'pull_request',
          actor_login: p.user?.login ?? null,
          event_title: `PR #${p.number} (${p.state}): ${p.title}`,
          event_url: p.html_url,
          occurred_at: p.updated_at,
        });
      }
    }

    if (issuesRes.ok) {
      const issues = (await issuesRes.json()) as Array<{
        id: number;
        number: number;
        title: string;
        state: string;
        html_url: string;
        updated_at: string;
        pull_request?: unknown;
        user?: { login?: string } | null;
      }>;
      for (const iss of issues) {
        if (iss.pull_request) continue;
        eventsToUpsert.push({
          repository_id: repoRow.id,
          provider_delivery_id: `issue:${iss.id}`,
          event_type: 'issue',
          actor_login: iss.user?.login ?? null,
          event_title: `Issue #${iss.number} (${iss.state}): ${iss.title}`,
          event_url: iss.html_url,
          occurred_at: iss.updated_at,
        });
      }
    }

    if (eventsToUpsert.length > 0) {
      const { error: evErr } = await adminClient
        .from('github_events')
        .upsert(eventsToUpsert, { onConflict: 'provider_delivery_id' });
      if (evErr) throw new AppError(500, 'DATABASE_ERROR', evErr.message);
    }

    return createSuccessResponse(req, {
      repository: repoRow,
      synced_count: eventsToUpsert.length,
    });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
