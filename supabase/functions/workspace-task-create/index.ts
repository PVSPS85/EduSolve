/**
 * Edge Function: workspace-task-create
 *
 * Creates a new task inside a private workspace.
 * Caller must be an active workspace member with role 'ngo_representative' or 'student_lead'.
 * If an assignee_id is provided, the assignee must also be an active workspace member.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const WorkspaceTaskCreateSchema = z.object({
  workspace_id: CommonSchemas.uuid,
  title: CommonSchemas.nonEmptyString(180),
  description: z.string().max(5000).optional().nullable(),
  assignee_id: CommonSchemas.uuid.optional().nullable(),
  deadline: CommonSchemas.dateString.optional().nullable(),
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, WorkspaceTaskCreateSchema);
    const supabase = createUserClient(req);

    // Verify caller workspace membership and task creation role
    const { data: callerMember, error: memErr } = await supabase
      .from('project_members')
      .select('role, status')
      .eq('workspace_id', body.workspace_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) {
      throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    }
    if (!callerMember || callerMember.status !== 'active') {
      throw new AppError(403, 'FORBIDDEN', 'You are not an active member of this workspace.');
    }
    if (!['ngo_representative', 'student_lead'].includes(callerMember.role)) {
      throw new AppError(403, 'FORBIDDEN', 'Only NGO representatives and student leads can create workspace tasks.');
    }

    // If assignee specified, verify assignee is also an active workspace member
    if (body.assignee_id) {
      const { data: assigneeMember, error: assignErr } = await supabase
        .from('project_members')
        .select('id, status')
        .eq('workspace_id', body.workspace_id)
        .eq('user_id', body.assignee_id)
        .maybeSingle();

      if (assignErr) {
        throw new AppError(500, 'DATABASE_ERROR', assignErr.message);
      }
      if (!assigneeMember || assigneeMember.status !== 'active') {
        throw new AppError(400, 'BAD_REQUEST', 'Task assignee must be an active member of this workspace.');
      }
    }

    // Insert task via service-role client after explicit caller authorization above
    const adminClient = createServiceRoleClient();
    const { data: task, error: insertErr } = await adminClient
      .from('workspace_tasks')
      .insert({
        workspace_id: body.workspace_id,
        created_by: caller.id,
        title: body.title,
        description: body.description ?? null,
        assignee_id: body.assignee_id ?? null,
        deadline: body.deadline ?? null,
        status: 'todo',
      })
      .select()
      .single();

    if (insertErr) {
      throw new AppError(400, 'BAD_REQUEST', insertErr.message);
    }

    return createSuccessResponse(req, { task }, 201);
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
