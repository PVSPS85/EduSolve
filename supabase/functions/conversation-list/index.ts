/**
 * Edge Function: conversation-list
 *
 * Lists all conversations where the authenticated caller is an active member.
 * Returns joined project titles, organizations, and unread indicators.
 */

import { handleCorsPreflight } from '../_shared/cors.ts';
import { createErrorResponse, createSuccessResponse, AppError } from '../_shared/errors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { createUserClient } from '../_shared/supabaseClient.ts';

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'GET') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Only GET requests are accepted.');
    }

    const caller = await requireAuth(req);
    const supabase = createUserClient(req);

    // Fetch conversation memberships for caller
    const { data: memberships, error: memErr } = await supabase
      .from('conversation_members')
      .select(`
        conversation_id,
        joined_at,
        last_read_at,
        conversations (
          id,
          type,
          project_id,
          organization_id,
          student_id,
          created_at,
          updated_at,
          projects (
            id,
            title,
            cover_image_path
          ),
          organizations (
            id,
            display_name,
            logo_path
          )
        )
      `)
      .eq('user_id', caller.id)
      .eq('status', 'active')
      .order('joined_at', { ascending: false });

    if (memErr) throw new AppError(500, 'DATABASE_ERROR', memErr.message);

    const rawConvs = (memberships ?? [])
      .map((m) => m.conversations as unknown as { id: string; student_id: string | null } | null)
      .filter((c): c is { id: string; student_id: string | null } => Boolean(c));

    const convIds = rawConvs.map((c) => c.id);
    const studentIds = Array.from(
      new Set(rawConvs.map((c) => c.student_id).filter((id): id is string => Boolean(id))),
    );

    // Fetch student profiles via user-scoped client (respecting RLS)
    const studentProfilesMap = new Map<
      string,
      { id: string; display_name: string; avatar_path: string | null }
    >();
    if (studentIds.length > 0) {
      const { data: studentProfiles } = await supabase
        .from('profiles')
        .select('id, display_name, avatar_path')
        .in('id', studentIds);
      for (const p of studentProfiles ?? []) {
        studentProfilesMap.set(p.id, p);
      }
    }

    // Fetch active conversation members + profiles (respecting RLS)
    const membersByConv = new Map<
      string,
      Array<{ user_id: string; display_name: string; avatar_path: string | null }>
    >();
    if (convIds.length > 0) {
      const { data: allMembers } = await supabase
        .from('conversation_members')
        .select('conversation_id, user_id, profiles (id, display_name, avatar_path)')
        .in('conversation_id', convIds)
        .eq('status', 'active');

      for (const row of allMembers ?? []) {
        const profile = row.profiles as unknown as {
          id: string;
          display_name: string;
          avatar_path: string | null;
        } | null;
        const list = membersByConv.get(row.conversation_id) ?? [];
        list.push({
          user_id: row.user_id,
          display_name: profile?.display_name ?? 'Participant',
          avatar_path: profile?.avatar_path ?? null,
        });
        membersByConv.set(row.conversation_id, list);
      }
    }

    // Fetch latest non-deleted message per conversation for preview
    const latestMessageByConv = new Map<
      string,
      {
        body: string | null;
        message_type: string;
        encryption_version: string | null;
        created_at: string;
        sender_id: string;
      }
    >();
    if (convIds.length > 0) {
      const { data: recentMsgs } = await supabase
        .from('messages')
        .select('conversation_id, body, message_type, encryption_version, created_at, sender_id')
        .in('conversation_id', convIds)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(Math.max(convIds.length * 3, 30));

      for (const msg of recentMsgs ?? []) {
        if (!latestMessageByConv.has(msg.conversation_id)) {
          latestMessageByConv.set(msg.conversation_id, {
            body: msg.encryption_version ? null : msg.body,
            message_type: msg.message_type,
            encryption_version: msg.encryption_version ?? null,
            created_at: msg.created_at,
            sender_id: msg.sender_id,
          });
        }
      }
    }

    const conversations = (memberships ?? []).map((m) => {
      const conv = m.conversations as unknown as {
        id: string;
        student_id: string | null;
      } | null;
      const convId = conv?.id ?? m.conversation_id;
      return {
        membership: {
          joined_at: m.joined_at,
          last_read_at: m.last_read_at,
        },
        conversation: m.conversations,
        student_profile: conv?.student_id
          ? studentProfilesMap.get(conv.student_id) ?? null
          : null,
        participants: membersByConv.get(convId) ?? [],
        latest_message: latestMessageByConv.get(convId) ?? null,
      };
    });

    return createSuccessResponse(req, { caller_id: caller.id, conversations });
  } catch (err) {
    return createErrorResponse(req, err);
  }
});
