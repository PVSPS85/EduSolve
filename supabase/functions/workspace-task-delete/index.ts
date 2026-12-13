/**
 * Edge Function: workspace-task-delete
 *
 * Deletes a task from public.workspace_tasks.
 * Security validations:
 * 1. Authenticates caller JWT via requireAuth().
 * 2. Verifies task exists and caller is an active 'ngo_representative' in the task's workspace.
 * 3. Deletes strictly via service-role client after authorization succeeds.
 * 4. Appends a workspace_activity audit record.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const TaskDeleteSchema = z
  .object({
    task_id: CommonSchemas.uuid,
  })
  .strict();

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, TaskDeleteSchema);
    const supabase = createUserClient(req);

    // 1. Fetch task to resolve workspace_id
    const { data: task, error: taskErr } = await supabase
      .from('workspace_tasks')
      .select('id, workspace_id, title')
      .eq('id', body.task_id)
      .maybeSingle();

    if (taskErr) {
      throw new AppError(500, 'DATABASE_ERROR', taskErr.message);
    }
    if (!task) {
      throw new AppError(404, 'NOT_FOUND', 'Workspace task not found.');
    }

    // 2. Only active NGO representatives in this workspace may delete tasks
    const { data: member, error: memErr } = await supabase
      .from('project_members')
      .select('role, status')
      .eq('workspace_id', task.workspace_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) {
      throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    }
    if (!member || member.status !== 'active' || member.role !== 'ngo_representative') {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Only authorized NGO representatives may delete workspace tasks.',
      );
    }

    // 3. Delete task via service-role client after authorization
    const adminClient = createServiceRoleClient();
    const { error: delErr } = await adminClient
      .from('workspace_tasks')
      .delete()
      .eq('id', task.id)
      .eq('workspace_id', task.workspace_id);

    if (delErr) {
      throw new AppError(500, 'DATABASE_ERROR', delErr.message);
    }

    // 4. Append workspace activity entry
    await adminClient.from('workspace_activity').insert({
      workspace_id: task.workspace_id,
      actor_id: caller.id,
      event_type: 'task_deleted',
      summary: `Deleted task '${task.title}'.`,
      details: {
        task_id: task.id,
        title: task.title,
      },
    });

    return createSuccessResponse(req, {
      deleted_task_id: task.id,
      message: 'Task deleted successfully.',
    });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
