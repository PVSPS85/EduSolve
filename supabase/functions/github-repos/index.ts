import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createServiceRoleClient, createUserClient } from '../_shared/supabaseClient.ts';
import { getValidWorkspaceGithubToken, requireWorkspaceMember } from '../_shared/githubClient.ts';

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'GET') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only GET requests are accepted.');
    }

    const caller = await requireAuth(req);
    const url = new URL(req.url);
    const workspaceId = url.searchParams.get('workspace_id');
    if (!workspaceId) {
      throw new AppError(400, 'BAD_REQUEST', "Missing required query parameter 'workspace_id'.");
    }

    const supabase = createUserClient(req);
    await requireWorkspaceMember(supabase, workspaceId, caller.id);

    const adminClient = createServiceRoleClient();
    const { accessToken, githubLogin } = await getValidWorkspaceGithubToken(adminClient, workspaceId);

    const ghResp = await fetch('https://api.github.com/user/repos?sort=updated&per_page=50', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${accessToken}`,
        'User-Agent': 'EduSolve-Local',
      },
    });

    if (!ghResp.ok) {
      throw new AppError(502, 'GITHUB_API_ERROR', 'Unable to list repositories from GitHub.');
    }

    const repos = (await ghResp.json()) as Array<{
      node_id: string;
      full_name: string;
      html_url: string;
      private: boolean;
      default_branch: string;
    }>;

    return createSuccessResponse(req, {
      github_login: githubLogin,
      repositories: repos.map((r) => ({
        node_id: r.node_id,
        full_name: r.full_name,
        html_url: r.html_url,
        is_private: r.private,
        default_branch: r.default_branch,
      })),
    });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
