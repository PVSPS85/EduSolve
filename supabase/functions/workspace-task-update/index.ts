/**
 * Edge Function: workspace-task-update
 *
 * Updates a workspace task with fine-grained role-based field restrictions:
 * - NGO representatives and student leads can update all fields (title, description, assignee, deadline, status, completion note).
 * - Assigned collaborators can update status and completion note only.
 * - Non-assignee collaborators cannot modify the task.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const WorkspaceTaskUpdateSchema = z.object({
  task_id: CommonSchemas.uuid,
  changes: z.object({
    title: z.string().trim().min(1).max(180).optional(),
    description: z.string().max(5000).optional().nullable(),
    assignee_id: CommonSchemas.uuid.optional().nullable(),
    deadline: CommonSchemas.dateString.optional().nullable(),
    status: z.enum(['todo', 'in_progress', 'completed', 'blocked']).optional(),
    completion_note: z.string().max(2000).optional().nullable(),
  }).strict(),
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, WorkspaceTaskUpdateSchema);
    const supabase = createUserClient(req);

    // Fetch task
    const { data: task, error: taskErr } = await supabase
      .from('workspace_tasks')
      .select('id, workspace_id, assignee_id, status')
      .eq('id', body.task_id)
      .maybeSingle();

    if (taskErr) {
      throw new AppError(500, 'DATABASE_ERROR', taskErr.message);
    }
    if (!task) {
      throw new AppError(404, 'NOT_FOUND', 'Task not found.');
    }

    // Verify caller workspace membership
    const { data: callerMember, error: memErr } = await supabase
      .from('project_members')
      .select('role, status')
      .eq('workspace_id', task.workspace_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) {
      throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    }
    if (!callerMember || callerMember.status !== 'active') {
      throw new AppError(403, 'FORBIDDEN', 'You are not an active member of this workspace.');
    }

    const isLeadOrNgo = ['ngo_representative', 'student_lead'].includes(callerMember.role);
    const isAssignee = task.assignee_id === caller.id;

    if (!isLeadOrNgo && !isAssignee) {
      throw new AppError(403, 'FORBIDDEN', 'Collaborators can only update tasks assigned to them.');
    }

    // If caller is assignee only (not lead/NGO), disallow structural changes
    if (!isLeadOrNgo) {
      const { title, description, assignee_id, deadline } = body.changes;
      if (title !== undefined || description !== undefined || assignee_id !== undefined || deadline !== undefined) {
        throw new AppError(
          403,
          'FORBIDDEN',
          'Collaborators may only update task status and completion notes.',
        );
      }
    }

    // If reassigned, verify new assignee is an active workspace member
    if (body.changes.assignee_id && isLeadOrNgo) {
      const { data: newAssignee, error: assignErr } = await supabase
        .from('project_members')
        .select('id, status')
        .eq('workspace_id', task.workspace_id)
        .eq('user_id', body.changes.assignee_id)
        .maybeSingle();

      if (assignErr) {
        throw new AppError(500, 'DATABASE_ERROR', assignErr.message);
      }
      if (!newAssignee || newAssignee.status !== 'active') {
        throw new AppError(400, 'BAD_REQUEST', 'New assignee must be an active workspace member.');
      }
    }

    // Update task via service-role client after explicit caller authorization above
    const adminClient = createServiceRoleClient();
    const { data: updatedTask, error: updateErr } = await adminClient
      .from('workspace_tasks')
      .update(body.changes)
      .eq('id', body.task_id)
      .select()
      .single();

    if (updateErr) {
      throw new AppError(400, 'BAD_REQUEST', updateErr.message);
    }

    return createSuccessResponse(req, { task: updatedTask });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
