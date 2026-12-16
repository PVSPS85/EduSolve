/**
 * Edge Function: conversation-create
 *
 * Creates or retrieves a project conversation (direct chat between student and NGO, or project group).
 *
 * Requirements:
 * 1. Authenticate caller using requireAuth.
 * 2. Validate type ('direct' or 'project_group').
 * 3. Verify caller is either the student applicant or an authorized representative of the project organization.
 * 4. Verify no active user blocks exist between the parties.
 * 5. If conversation already exists, return existing conversation (idempotent).
 * 6. Add appropriate members to public.conversation_members.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient, createServiceRoleClient } from '../_shared/supabaseClient.ts';
import { validateRequestBody, z, CommonSchemas } from '../_shared/validation.ts';

const ConversationCreateSchema = z.object({
  type: z.enum(['direct', 'project_group']),
  project_id: CommonSchemas.uuid,
  student_id: CommonSchemas.uuid.optional().nullable(),
}).refine((data) => {
  if (data.type === 'direct' && !data.student_id) return false;
  if (data.type === 'project_group' && data.student_id) return false;
  return true;
}, {
  message: 'Direct conversations require student_id; project_group conversations must not supply student_id.',
  path: ['student_id'],
});

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only POST requests are accepted.');
    }

    const caller = await requireAuth(req);
    const body = await validateRequestBody(req, ConversationCreateSchema);
    const supabase = createUserClient(req);

    // 1. Fetch project and owning organization
    const { data: project, error: projErr } = await supabase
      .from('projects')
      .select('id, organization_id, status, created_by')
      .eq('id', body.project_id)
      .maybeSingle();

    if (projErr) throw new AppError(500, 'DATABASE_ERROR', projErr.message);
    if (!project) throw new AppError(404, 'NOT_FOUND', 'Project not found.');

    // 2. Determine caller's role relative to organization
    const { data: orgMembership } = await supabase
      .from('organization_members')
      .select('role, status')
      .eq('organization_id', project.organization_id)
      .eq('user_id', caller.id)
      .maybeSingle();

    const isOrgMember = orgMembership && orgMembership.status === 'active';
    const isStudent = body.student_id === caller.id;

    if (!isOrgMember && !isStudent) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to start a conversation for this project.');
    }

    // 3. For direct conversations, prevent self-messaging and check mutual user blocks
    if (body.type === 'direct' && body.student_id) {
      if (isOrgMember && body.student_id === caller.id) {
        throw new AppError(400, 'BAD_REQUEST', 'You cannot start a direct conversation with your own account.');
      }
      // Find primary organization contact (project creator or first active owner/manager)
      const targetUserId = isOrgMember ? body.student_id : project.created_by;
      if (targetUserId === caller.id) {
        throw new AppError(400, 'BAD_REQUEST', 'You cannot start a direct conversation with your own account.');
      }

      const { data: block } = await supabase
        .from('user_blocks')
        .select('id')
        .or(`and(blocker_id.eq.${caller.id},blocked_user_id.eq.${targetUserId}),and(blocker_id.eq.${targetUserId},blocked_user_id.eq.${caller.id})`)
        .maybeSingle();

      if (block) {
        throw new AppError(403, 'FORBIDDEN', 'Communication is unavailable between these users due to an active block.');
      }

      // Check if direct conversation already exists (via service role after caller authorization above)
      const adminClient = createServiceRoleClient();
      const { data: existingConv } = await adminClient
        .from('conversations')
        .select('id, type, project_id, organization_id, student_id, created_at')
        .eq('type', 'direct')
        .eq('project_id', body.project_id)
        .eq('organization_id', project.organization_id)
        .eq('student_id', body.student_id)
        .maybeSingle();

      if (existingConv) {
        await adminClient.from('conversation_members').upsert(
          [
            { conversation_id: existingConv.id, user_id: body.student_id, status: 'active' },
            { conversation_id: existingConv.id, user_id: caller.id, status: 'active' },
            { conversation_id: existingConv.id, user_id: project.created_by, status: 'active' },
          ],
          { onConflict: 'conversation_id,user_id' },
        );
        return createSuccessResponse(req, { conversation: existingConv });
      }

      // Create new direct conversation via service-role client after explicit authorization
      const { data: newConv, error: convErr } = await adminClient
        .from('conversations')
        .insert({
          type: 'direct',
          project_id: body.project_id,
          organization_id: project.organization_id,
          student_id: body.student_id,
          created_by: caller.id,
        })
        .select()
        .single();

      if (convErr) {
        if (convErr.code === '23505') {
          // Concurrent creation: fetch and return the created conversation
          const { data: existing } = await supabase
            .from('conversations')
            .select('*')
            .eq('type', 'direct')
            .eq('project_id', body.project_id)
            .eq('organization_id', project.organization_id)
            .eq('student_id', body.student_id)
            .maybeSingle();
          if (existing) return createSuccessResponse(req, { conversation: existing });
        }
        throw new AppError(400, 'BAD_REQUEST', convErr.message);
      }

      // Add both members
      await adminClient.from('conversation_members').insert([
        { conversation_id: newConv.id, user_id: body.student_id, status: 'active' },
        { conversation_id: newConv.id, user_id: project.created_by, status: 'active' },
      ]);

      return createSuccessResponse(req, { conversation: newConv }, 201);
    }

    // 4. Project Group Conversation
    if (!isOrgMember) {
      throw new AppError(403, 'FORBIDDEN', 'Only organization members can create project group conversations.');
    }

    const { data: existingGroup } = await supabase
      .from('conversations')
      .select('id, type, project_id, organization_id, created_at')
      .eq('type', 'project_group')
      .eq('project_id', body.project_id)
      .eq('organization_id', project.organization_id)
      .maybeSingle();

    if (existingGroup) {
      return createSuccessResponse(req, { conversation: existingGroup });
    }

    const adminClient = createServiceRoleClient();
    const { data: newGroup, error: groupErr } = await adminClient
      .from('conversations')
      .insert({
        type: 'project_group',
        project_id: body.project_id,
        organization_id: project.organization_id,
        created_by: caller.id,
      })
      .select()
      .single();

    if (groupErr) {
      if (groupErr.code === '23505') {
        const { data: existingGroupConv } = await supabase
          .from('conversations')
          .select('*')
          .eq('type', 'project_group')
          .eq('project_id', body.project_id)
          .eq('organization_id', project.organization_id)
          .maybeSingle();
        if (existingGroupConv) return createSuccessResponse(req, { conversation: existingGroupConv });
      }
      throw new AppError(400, 'BAD_REQUEST', groupErr.message);
    }

    // Add creator as first member
    await adminClient.from('conversation_members').insert({
      conversation_id: newGroup.id,
      user_id: caller.id,
      status: 'active',
    });

    return createSuccessResponse(req, { conversation: newGroup }, 201);
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
