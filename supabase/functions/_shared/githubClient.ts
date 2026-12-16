import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.8';
import { AppError } from './errors.ts';

export const DEFAULT_GITHUB_REDIRECT_URI =
  'http://127.0.0.1:54321/functions/v1/github-oauth-callback';

export function getGithubOAuthConfig() {
  const clientId = (Deno.env.get('GITHUB_CLIENT_ID') ?? '').trim();
  const clientSecret = (Deno.env.get('GITHUB_CLIENT_SECRET') ?? '').trim();
  const redirectUri = (
    Deno.env.get('GITHUB_REDIRECT_URI') ?? DEFAULT_GITHUB_REDIRECT_URI
  ).trim();

  if (!clientId || !clientSecret) {
    throw new AppError(
      503,
      'GITHUB_NOT_CONFIGURED',
      'GitHub OAuth is not configured on the server. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in supabase/.env.local.',
    );
  }

  return { clientId, clientSecret, redirectUri };
}

export async function requireWorkspaceMember(
  supabase: SupabaseClient,
  workspaceId: string,
  userId: string,
) {
  const { data: member, error } = await supabase
    .from('project_members')
    .select('id, role, status')
    .eq('workspace_id', workspaceId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw new AppError(500, 'DATABASE_ERROR', error.message);
  if (!member || member.status !== 'active') {
    throw new AppError(403, 'FORBIDDEN', 'You are not an active member of this workspace.');
  }
  return member;
}

export async function getValidWorkspaceGithubToken(
  adminClient: SupabaseClient,
  workspaceId: string,
): Promise<{ accessToken: string; githubLogin: string | null }> {
  const { data: rows, error } = await adminClient.rpc(
    'internal_get_github_oauth_token',
    { p_workspace_id: workspaceId },
  );

  if (error) throw new AppError(500, 'DATABASE_ERROR', error.message);
  const tokenRow = Array.isArray(rows) ? rows[0] : rows;
  if (!tokenRow) {
    throw new AppError(
      401,
      'GITHUB_NOT_CONNECTED',
      'GitHub is not connected for this workspace. Please connect GitHub first.',
    );
  }

  const expiresAtMs = tokenRow.expires_at ? new Date(tokenRow.expires_at).getTime() : null;
  const isExpiringSoon = expiresAtMs !== null && expiresAtMs - Date.now() < 60_000;

  if (!isExpiringSoon) {
    return { accessToken: tokenRow.access_token, githubLogin: tokenRow.github_login };
  }

  if (!tokenRow.refresh_token) {
    throw new AppError(
      401,
      'GITHUB_TOKEN_EXPIRED',
      'GitHub authorization expired. Please reconnect GitHub.',
    );
  }

  const { clientId, clientSecret } = getGithubOAuthConfig();
  const refreshResp = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      refresh_token: tokenRow.refresh_token,
    }),
  });

  const refreshed = await refreshResp.json();
  if (!refreshResp.ok || !refreshed.access_token) {
    throw new AppError(
      401,
      'GITHUB_TOKEN_EXPIRED',
      'Unable to refresh GitHub authorization. Please reconnect GitHub.',
    );
  }

  const nextExpiresAt = refreshed.expires_in
    ? new Date(Date.now() + Number(refreshed.expires_in) * 1000).toISOString()
    : null;

  await adminClient.rpc('internal_upsert_github_oauth_token', {
    p_workspace_id: workspaceId,
    p_user_id: tokenRow.user_id,
    p_github_login: tokenRow.github_login,
    p_access_token: refreshed.access_token,
    p_refresh_token: refreshed.refresh_token ?? tokenRow.refresh_token,
    p_token_type: 'bearer',
    p_scope: 'read:user repo',
    p_expires_at: nextExpiresAt,
  });

  return { accessToken: refreshed.access_token, githubLogin: tokenRow.github_login };
}
