import { createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { getGithubOAuthConfig } from '../_shared/githubClient.ts';

function redirectWithStatus(origin: string, params: Record<string, string>) {
  const qs = new URLSearchParams(params).toString();
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${origin}/workspace?${qs}`,
    },
  });
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const oauthErr = url.searchParams.get('error');
  const fallbackOrigin = 'http://localhost:5173';

  if (oauthErr) {
    return redirectWithStatus(fallbackOrigin, {
      github_error: url.searchParams.get('error_description') || oauthErr,
    });
  }

  if (!code || !state) {
    return redirectWithStatus(fallbackOrigin, {
      github_error: 'Missing OAuth code or state parameter.',
    });
  }

  const adminClient = createServiceRoleClient();

  try {
    // Atomically validate and consume CSRF state
    const { data: stateRows, error: stateErr } = await adminClient.rpc(
      'internal_consume_github_oauth_state',
      { p_state: state },
    );
    const stateRow = Array.isArray(stateRows) ? stateRows[0] : stateRows;

    if (stateErr || !stateRow) {
      return redirectWithStatus(fallbackOrigin, {
        github_error: 'Invalid or expired GitHub OAuth state. Please try connecting again.',
      });
    }

    const origin = stateRow.redirect_origin || fallbackOrigin;
    const { clientId, clientSecret, redirectUri } = getGithubOAuthConfig();

    const tokenResp = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });

    const tokenJson = await tokenResp.json();
    if (!tokenResp.ok || !tokenJson.access_token) {
      return redirectWithStatus(origin, {
        github_error: tokenJson.error_description || tokenJson.error || 'Token exchange failed.',
      });
    }

    // Fetch GitHub user login
    let githubLogin: string | null = null;
    const userResp = await fetch('https://api.github.com/user', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${tokenJson.access_token}`,
        'User-Agent': 'EduSolve-Local',
      },
    });
    if (userResp.ok) {
      const ghUser = await userResp.json();
      githubLogin = ghUser.login ?? null;
    }

    const expiresAt = tokenJson.expires_in
      ? new Date(Date.now() + Number(tokenJson.expires_in) * 1000).toISOString()
      : null;

    const { error: saveErr } = await adminClient.rpc('internal_upsert_github_oauth_token', {
      p_workspace_id: stateRow.workspace_id,
      p_user_id: stateRow.user_id,
      p_github_login: githubLogin,
      p_access_token: tokenJson.access_token,
      p_refresh_token: tokenJson.refresh_token ?? null,
      p_token_type: tokenJson.token_type ?? 'bearer',
      p_scope: tokenJson.scope ?? 'read:user repo',
      p_expires_at: expiresAt,
    });

    if (saveErr) {
      return redirectWithStatus(origin, {
        github_error: 'Unable to store GitHub connection securely.',
      });
    }

    return redirectWithStatus(origin, {
      github_connected: '1',
      workspace_id: stateRow.workspace_id,
    });
  } catch (err) {
    return redirectWithStatus(fallbackOrigin, {
      github_error: err instanceof Error ? err.message : 'GitHub OAuth callback failed.',
    });
  }
});
