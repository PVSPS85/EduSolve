import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createServiceRoleClient, createUserClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';
import { requireWorkspaceMember } from '../_shared/githubClient.ts';

const DisconnectSchema = z.object({
  workspace_id: CommonSchemas.uuid,
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, DisconnectSchema);
    const supabase = createUserClient(req);
    await requireWorkspaceMember(supabase, body.workspace_id, caller.id);

    const adminClient = createServiceRoleClient();
    await adminClient.rpc('internal_delete_github_oauth_token', {
      p_workspace_id: body.workspace_id,
    });

    await adminClient
      .from('github_repositories')
      .update({ connection_status: 'disconnected', updated_at: new Date().toISOString() })
      .eq('workspace_id', body.workspace_id);

    return createSuccessResponse(req, { disconnected: true });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
