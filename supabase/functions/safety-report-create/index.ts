/**
 * Edge Function: safety-report-create
 *
 * Creates a safety and moderation report submitted by the authenticated caller.
 *
 * Category Enum:
 * 'suspicious_request', 'personal_information', 'harassment', 'misleading_project',
 * 'impersonation', 'inappropriate_content', 'other'
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const SafetyReportCreateSchema = z.object({
  category: z.enum([
    'suspicious_request',
    'personal_information',
    'harassment',
    'misleading_project',
    'impersonation',
    'inappropriate_content',
    'other',
  ]),
  description: z.string().trim().min(5, 'Description must be at least 5 characters').max(3000),
  target_user_id: CommonSchemas.uuid.optional().nullable(),
  conversation_id: CommonSchemas.uuid.optional().nullable(),
  message_id: CommonSchemas.uuid.optional().nullable(),
  project_id: CommonSchemas.uuid.optional().nullable(),
  review_id: CommonSchemas.uuid.optional().nullable(),
}).refine((data) => {
  return (
    data.target_user_id !== null && data.target_user_id !== undefined ||
    data.conversation_id !== null && data.conversation_id !== undefined ||
    data.message_id !== null && data.message_id !== undefined ||
    data.project_id !== null && data.project_id !== undefined ||
    data.review_id !== null && data.review_id !== undefined
  );
}, {
  message: 'At least one target entity (user, conversation, message, project, or review) must be reported.',
  path: ['target_user_id'],
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, SafetyReportCreateSchema);
    const supabase = createUserClient(req);

    // Insert safety report via service-role client after caller authentication
    const adminClient = createServiceRoleClient();
    const { data: report, error: insertErr } = await adminClient
      .from('safety_reports')
      .insert({
        reporter_id: caller.id,
        category: body.category,
        description: body.description,
        target_user_id: body.target_user_id ?? null,
        conversation_id: body.conversation_id ?? null,
        message_id: body.message_id ?? null,
        project_id: body.project_id ?? null,
        review_id: body.review_id ?? null,
        status: 'open',
      })
      .select()
      .single();

    if (insertErr) throw new AppError(400, 'BAD_REQUEST', insertErr.message);

    return createSuccessResponse(req, { report }, 201);
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
