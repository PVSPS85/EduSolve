/**
 * Edge Function: workspace-progress-create
 *
 * Persists a daily progress update in public.progress_updates for an active workspace member.
 * Upserts on (workspace_id, author_id, report_date) to match the schema unique constraint.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const safeGithubUrl = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'GitHub URL must be a valid http:// or https:// URL.' },
  )
  .nullable()
  .optional();

const ProgressCreateSchema = z
  .object({
    workspace_id: CommonSchemas.uuid,
    completed_work: z
      .string()
      .trim()
      .min(3, { message: 'Completed work must be at least 3 characters.' })
      .max(5000, { message: 'Completed work must be 5000 characters or fewer.' }),
    next_steps: z.string().trim().max(3000).nullable().optional(),
    blockers: z.string().trim().max(3000).nullable().optional(),
    related_task_id: CommonSchemas.uuid.nullable().optional(),
    github_url: safeGithubUrl,
    report_date: CommonSchemas.dateString.optional(),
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
    const body = await validateRequestBody(req, ProgressCreateSchema);
    const supabase = createUserClient(req);

    // 1. Verify caller is an active member of the workspace
    const { data: member, error: memErr } = await supabase
      .from('project_members')
      .select('role, status')
      .eq('workspace_id', body.workspace_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (memErr) {
      throw new AppError(500, 'DATABASE_ERROR', memErr.message);
    }
    if (!member || member.status !== 'active') {
      throw new AppError(403, 'FORBIDDEN', 'You are not an active member of this workspace.');
    }

    // 2. If related_task_id provided, verify it belongs to this workspace
    if (body.related_task_id) {
      const { data: task, error: taskErr } = await supabase
        .from('workspace_tasks')
        .select('id, workspace_id')
        .eq('id', body.related_task_id)
        .maybeSingle();

      if (taskErr) {
        throw new AppError(500, 'DATABASE_ERROR', taskErr.message);
      }
      if (!task || task.workspace_id !== body.workspace_id) {
        throw new AppError(400, 'BAD_REQUEST', 'Related task does not belong to this workspace.');
      }
    }

    const reportDate = body.report_date ?? new Date().toISOString().slice(0, 10);

    // 3. Persist daily progress update (upsert for same author/workspace/date)
    const adminClient = createServiceRoleClient();
    const { data: updateRecord, error: upsertErr } = await adminClient
      .from('progress_updates')
      .upsert(
        {
          workspace_id: body.workspace_id,
          author_id: caller.id,
          report_date: reportDate,
          completed_work: body.completed_work,
          next_steps: body.next_steps ?? null,
          blockers: body.blockers ?? null,
          related_task_id: body.related_task_id ?? null,
          github_url: body.github_url ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'workspace_id,author_id,report_date' },
      )
      .select()
      .single();

    if (upsertErr) {
      throw new AppError(400, 'BAD_REQUEST', upsertErr.message);
    }

    // 4. Append workspace activity entry
    await adminClient.from('workspace_activity').insert({
      workspace_id: body.workspace_id,
      actor_id: caller.id,
      event_type: 'progress_submitted',
      summary: `Submitted a daily progress report for ${reportDate}.`,
      details: {
        progress_update_id: updateRecord.id,
        report_date: reportDate,
        related_task_id: body.related_task_id ?? null,
      },
    });

    return createSuccessResponse(req, { progress_update: updateRecord }, 201);
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
