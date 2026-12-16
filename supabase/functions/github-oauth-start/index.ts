import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createServiceRoleClient, createUserClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';
import { getGithubOAuthConfig, requireWorkspaceMember } from '../_shared/githubClient.ts';

const StartSchema = z.object({
  workspace_id: CommonSchemas.uuid,
  redirect_origin: z.string().url().max(300).optional(),
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, StartSchema);
    const supabase = createUserClient(req);
    await requireWorkspaceMember(supabase, body.workspace_id, caller.id);

    const { clientId, redirectUri } = getGithubOAuthConfig();

    const origin =
      body.redirect_origin ||
      req.headers.get('origin') ||
      'http://localhost:5173';

    const stateBytes = new Uint8Array(24);
    crypto.getRandomValues(stateBytes);
    const state = Array.from(stateBytes, (b) => b.toString(16).padStart(2, '0')).join('');

    const adminClient = createServiceRoleClient();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { error: stateErr } = await adminClient.rpc('internal_create_github_oauth_state', {
      p_state: state,
      p_user_id: caller.id,
      p_workspace_id: body.workspace_id,
      p_redirect_origin: origin.replace(/\/+$/, ''),
      p_expires_at: expiresAt,
    });

    if (stateErr) throw new AppError(500, 'DATABASE_ERROR', stateErr.message);

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: 'read:user repo',
      state,
    });

    return createSuccessResponse(req, {
      authorize_url: `https://github.com/login/oauth/authorize?${params.toString()}`,
    });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
