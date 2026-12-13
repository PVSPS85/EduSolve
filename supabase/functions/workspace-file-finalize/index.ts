/**
 * Edge Function: workspace-file-finalize
 *
 * Validates an uploaded private file object in Supabase Storage and records metadata
 * in public.workspace_files.
 *
 * Security validations:
 * 1. Caller must be an active member of the target workspace.
 * 2. Storage path prefix MUST match the workspace: '{workspace_id}/...'.
 * 3. File size must be positive and not exceed 50 MiB (52,428,800 bytes).
 * 4. MIME type must be on the permitted allowlist.
 * 5. If related_task_id is provided, the task must belong to this workspace.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const MAX_FILE_SIZE_BYTES = 52428800; // 50 MiB

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'text/plain',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp',
];

const WorkspaceFileFinalizeSchema = z.object({
  workspace_id: CommonSchemas.uuid,
  storage_path: CommonSchemas.nonEmptyString(500),
  original_file_name: CommonSchemas.nonEmptyString(255),
  mime_type: z.string().refine((val) => ALLOWED_MIME_TYPES.includes(val), {
    message: 'MIME type is not permitted. Allowed: documents, spreadsheets, slides, text, images, and zip files.',
  }),
  size_bytes: z.number().int().min(1).max(MAX_FILE_SIZE_BYTES, {
    message: 'File size exceeds maximum limit of 50 MiB.',
  }),
  related_task_id: CommonSchemas.uuid.optional().nullable(),
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, WorkspaceFileFinalizeSchema);
    const supabase = createUserClient(req);

    // 1. Verify caller workspace membership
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

    // 2. Validate storage path isolation: Storage path MUST begin with '<workspace_id>/'
    const expectedPrefix = `${body.workspace_id}/`;
    if (!body.storage_path.startsWith(expectedPrefix)) {
      throw new AppError(
        400,
        'BAD_REQUEST',
        `Invalid storage path. Files for this workspace must reside under '${expectedPrefix}'.`,
      );
    }

    // 2b. Confirm the object actually exists in Supabase Storage under bucket 'workspace-files'
    const storagePathWithoutPrefix = body.storage_path.substring(expectedPrefix.length);
    const folderPath = storagePathWithoutPrefix.includes('/')
      ? `${body.workspace_id}/${storagePathWithoutPrefix.substring(0, storagePathWithoutPrefix.lastIndexOf('/'))}`
      : body.workspace_id;
    const targetFileName = storagePathWithoutPrefix.includes('/')
      ? storagePathWithoutPrefix.substring(storagePathWithoutPrefix.lastIndexOf('/') + 1)
      : storagePathWithoutPrefix;

    const { data: listedFiles, error: listErr } = await supabase.storage
      .from('workspace-files')
      .list(folderPath, {
        search: targetFileName,
      });

    if (listErr) {
      throw new AppError(500, 'STORAGE_ERROR', `Failed to verify storage object: ${listErr.message}`);
    }

    const matchedFile = listedFiles?.find((f) => f.name === targetFileName);
    if (!matchedFile) {
      throw new AppError(
        404,
        'NOT_FOUND',
        'Storage object not found in bucket. Upload the file to storage before finalizing metadata.',
      );
    }

    // 2c. Validate MIME type and file size against trusted Storage metadata if available
    const trustedSize = matchedFile.metadata?.size;
    const trustedMime = matchedFile.metadata?.mimetype;

    if (typeof trustedSize === 'number') {
      if (trustedSize > MAX_FILE_SIZE_BYTES) {
        throw new AppError(400, 'BAD_REQUEST', 'Actual storage file size exceeds maximum limit of 50 MiB.');
      }
      if (Math.abs(trustedSize - body.size_bytes) > 1024) { // Allow slight discrepancy if chunked
        throw new AppError(400, 'BAD_REQUEST', 'Reported file size does not match storage object size.');
      }
    }

    if (typeof trustedMime === 'string' && trustedMime !== 'application/octet-stream') {
      if (!ALLOWED_MIME_TYPES.includes(trustedMime)) {
        throw new AppError(400, 'BAD_REQUEST', `Storage object MIME type '${trustedMime}' is not permitted.`);
      }
    }

    // 3. If related_task_id provided, ensure task belongs to this workspace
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

    // 4. Insert metadata record in public.workspace_files via service-role client after authorization & storage check
    const adminClient = createServiceRoleClient();
    const { data: fileRecord, error: insertErr } = await adminClient
      .from('workspace_files')
      .insert({
        workspace_id: body.workspace_id,
        uploaded_by: caller.id,
        related_task_id: body.related_task_id ?? null,
        storage_path: body.storage_path,
        original_file_name: body.original_file_name,
        mime_type: body.mime_type,
        size_bytes: body.size_bytes,
      })
      .select()
      .single();

    if (insertErr) {
      if (insertErr.code === '23505') {
        throw new AppError(409, 'CONFLICT', 'A file with this storage path has already been registered.');
      }
      throw new AppError(400, 'BAD_REQUEST', insertErr.message);
    }

    // 5. Append workspace audit activity
    await adminClient.from('workspace_activity').insert({
      workspace_id: body.workspace_id,
      actor_id: caller.id,
      event_type: 'file_uploaded',
      summary: `File '${body.original_file_name}' uploaded to workspace.`,
      details: {
        file_id: fileRecord.id,
        file_name: body.original_file_name,
        size_bytes: body.size_bytes,
      },
    });

    return createSuccessResponse(req, { file: fileRecord }, 201);
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
