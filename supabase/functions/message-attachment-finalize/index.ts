/**
 * Edge Function: message-attachment-finalize
 *
 * Validates an uploaded message attachment object in Supabase Storage bucket 'message-attachments'
 * and records metadata in public.message_attachments.
 *
 * Security requirements:
 * 1. Caller must be the sender of the associated message.
 * 2. Storage path prefix MUST begin with '<conversation_id>/'.
 * 3. File size must be positive and not exceed 20 MiB (20,971,520 bytes).
 * 4. MIME type must match permitted allowlist for message-attachments.
 * 5. Verify object exists in Storage before recording metadata.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const MAX_ATTACHMENT_SIZE_BYTES = 20971520; // 20 MiB

const ALLOWED_ATTACHMENT_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

const MessageAttachmentFinalizeSchema = z.object({
  message_id: CommonSchemas.uuid,
  storage_path: CommonSchemas.nonEmptyString(500),
  original_file_name: CommonSchemas.nonEmptyString(255),
  mime_type: z.string().refine((val) => ALLOWED_ATTACHMENT_MIMES.includes(val), {
    message: 'MIME type is not permitted for message attachments.',
  }),
  size_bytes: z.number().int().min(1).max(MAX_ATTACHMENT_SIZE_BYTES, {
    message: 'File size exceeds maximum attachment limit of 20 MiB.',
  }),
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, MessageAttachmentFinalizeSchema);
    const supabase = createUserClient(req);

    // 1. Fetch message and verify caller is the sender
    const { data: message, error: msgErr } = await supabase
      .from('messages')
      .select('id, conversation_id, sender_id')
      .eq('id', body.message_id)
      .maybeSingle();

    if (msgErr) throw new AppError(500, 'DATABASE_ERROR', msgErr.message);
    if (!message) throw new AppError(404, 'NOT_FOUND', 'Message not found.');
    if (message.sender_id !== caller.id) {
      throw new AppError(403, 'FORBIDDEN', 'Only the message sender can attach files to this message.');
    }

    // 2. Validate storage path isolation: Storage path MUST begin with '<conversation_id>/'
    const expectedPrefix = `${message.conversation_id}/`;
    if (!body.storage_path.startsWith(expectedPrefix)) {
      throw new AppError(
        400,
        'BAD_REQUEST',
        `Invalid storage path. Attachments for this conversation must reside under '${expectedPrefix}'.`,
      );
    }

    // 3. Confirm object exists in Storage under bucket 'message-attachments'
    const storagePathWithoutPrefix = body.storage_path.substring(expectedPrefix.length);
    const folderPath = storagePathWithoutPrefix.includes('/')
      ? `${message.conversation_id}/${storagePathWithoutPrefix.substring(0, storagePathWithoutPrefix.lastIndexOf('/'))}`
      : message.conversation_id;
    const targetFileName = storagePathWithoutPrefix.includes('/')
      ? storagePathWithoutPrefix.substring(storagePathWithoutPrefix.lastIndexOf('/') + 1)
      : storagePathWithoutPrefix;

    const { data: listedFiles, error: listErr } = await supabase.storage
      .from('message-attachments')
      .list(folderPath, { search: targetFileName });

    if (listErr) {
      throw new AppError(500, 'STORAGE_ERROR', `Failed to verify storage object: ${listErr.message}`);
    }

    const matchedFile = listedFiles?.find((f) => f.name === targetFileName);
    if (!matchedFile) {
      throw new AppError(
        404,
        'NOT_FOUND',
        'Storage attachment not found in bucket. Upload before finalizing metadata.',
      );
    }

    // 4. Validate metadata against trusted Storage attributes if present
    const trustedSize = matchedFile.metadata?.size;
    const trustedMime = matchedFile.metadata?.mimetype;

    if (typeof trustedSize === 'number') {
      if (trustedSize > MAX_ATTACHMENT_SIZE_BYTES) {
        throw new AppError(400, 'BAD_REQUEST', 'Actual storage file size exceeds 20 MiB limit.');
      }
    }
    if (typeof trustedMime === 'string' && trustedMime !== 'application/octet-stream') {
      if (!ALLOWED_ATTACHMENT_MIMES.includes(trustedMime)) {
        throw new AppError(400, 'BAD_REQUEST', `Storage object MIME type '${trustedMime}' is not permitted.`);
      }
    }

    // 5. Insert attachment metadata via service-role client after ownership & storage verification
    const adminClient = createServiceRoleClient();
    const { data: attachment, error: insertErr } = await adminClient
      .from('message_attachments')
      .insert({
        message_id: body.message_id,
        storage_path: body.storage_path,
        original_file_name: body.original_file_name,
        mime_type: body.mime_type,
        size_bytes: body.size_bytes,
      })
      .select()
      .single();

    if (insertErr) {
      if (insertErr.code === '23505') {
        throw new AppError(409, 'CONFLICT', 'An attachment with this storage path has already been registered.');
      }
      throw new AppError(400, 'BAD_REQUEST', insertErr.message);
    }

    return createSuccessResponse(req, { attachment }, 201);
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
