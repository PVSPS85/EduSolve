import { supabase } from '../lib/supabase';
import { invokeEdgeFunction } from './api';
import { e2eeService } from './e2eeService';
import { ChatAttachment, ChatMessage, Conversation } from '../types';

interface DbConversationListItem {
  membership: {
    joined_at: string;
    last_read_at: string | null;
  };
  conversation: {
    id: string;
    type: 'direct' | 'project_group';
    project_id: string | null;
    organization_id: string;
    student_id: string | null;
    created_at: string;
    updated_at: string;
    projects?: {
      id: string;
      title: string;
      cover_image_path: string | null;
    } | null;
    organizations?: {
      id: string;
      display_name: string;
      logo_path: string | null;
    } | null;
  } | null;
  student_profile?: {
    id: string;
    display_name: string;
    avatar_path: string | null;
  } | null;
  participants?: Array<{
    user_id: string;
    display_name: string;
    avatar_path: string | null;
  }>;
  latest_message?: {
    body: string | null;
    message_type: string;
    encryption_version?: string | null;
    created_at: string;
    sender_id: string;
  } | null;
}

interface DbMessageAttachment {
  id: string;
  storage_path: string;
  original_file_name: string;
  mime_type: string;
  size_bytes: number;
}

interface DbMessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  message_type: 'text' | 'image' | 'file' | 'system';
  body: string | null;
  reply_to_id: string | null;
  created_at: string;
  edited_at: string | null;
  encryption_version?: string | null;
  sender_device_id?: string | null;
  message_attachments?: DbMessageAttachment[];
  profiles?: {
    id: string;
    display_name: string;
    avatar_path: string | null;
  } | null;
}

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?crop=entropy&cs=tinysrgb&fit=crop&w=160&h=160';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function mapDbMessageToUi(
  row: DbMessageRow,
  currentUserId: string,
  currentUserRole: 'student' | 'ngo',
): ChatMessage {
  const isSelf = row.sender_id === currentUserId;
  const senderRole: 'student' | 'ngo' = isSelf
    ? currentUserRole
    : currentUserRole === 'student'
      ? 'ngo'
      : 'student';

  const attachments: ChatAttachment[] = (row.message_attachments ?? []).map((att) => ({
    id: att.id,
    type: att.mime_type.startsWith('image/') ? 'image' : 'document',
    url: att.storage_path,
    name: att.original_file_name,
    size: formatBytes(att.size_bytes),
    mimeType: att.mime_type,
  }));

  return {
    id: row.id,
    senderId: row.sender_id,
    senderName: row.profiles?.display_name ?? (isSelf ? 'You' : 'Participant'),
    senderRole,
    senderAvatar: row.profiles?.avatar_path || DEFAULT_AVATAR,
    content: row.body ?? '',
    timestamp: new Date(row.created_at).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    }),
    isOutgoing: isSelf,
    attachments: attachments.length > 0 ? attachments : undefined,
  };
}

export interface RealtimeMessagePayload {
  id: string;
  conversation_id: string;
  sender_id: string;
  message_type: 'text' | 'image' | 'file' | 'system';
  body: string | null;
  created_at: string;
  edited_at?: string | null;
  deleted_at?: string | null;
}

export function mapRealtimeMessageToUi(
  row: RealtimeMessagePayload,
  currentUserId: string,
  currentUserRole: 'student' | 'ngo',
  participants: Array<{ id: string; name: string; role: 'student' | 'ngo'; avatar: string }> = [],
): ChatMessage {
  const isSelf = row.sender_id === currentUserId;
  const participant = participants.find((p) => p.id === row.sender_id);
  const senderRole: 'student' | 'ngo' =
    participant?.role ??
    (isSelf ? currentUserRole : currentUserRole === 'student' ? 'ngo' : 'student');

  return {
    id: row.id,
    senderId: row.sender_id,
    senderName: participant?.name ?? (isSelf ? 'You' : 'Participant'),
    senderRole,
    senderAvatar: participant?.avatar || DEFAULT_AVATAR,
    content: row.body ?? '',
    timestamp: new Date(row.created_at).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    }),
    isOutgoing: isSelf,
  };
}

const ALLOWED_MESSAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const MAX_MESSAGE_ATTACHMENT_BYTES = 20971520; // 20 MiB

export const messageService = {
  async fetchConversations(
    currentUserId?: string,
    currentUserRole?: 'student' | 'ngo',
  ): Promise<Conversation[]> {
    const res = await invokeEdgeFunction<{
      caller_id?: string;
      conversations: DbConversationListItem[];
    }>('conversation-list', undefined, { method: 'GET' });

    const callerId = currentUserId || res.caller_id || '';
    const list: Conversation[] = [];
    for (const item of res.conversations ?? []) {
      const conv = item.conversation;
      if (!conv) continue;
      const lastRead = item.membership.last_read_at
        ? new Date(item.membership.last_read_at).getTime()
        : 0;
      const updated = new Date(conv.updated_at).getTime();
      const hasUnread = updated > lastRead;

      const participants = item.participants ?? [];
      const otherMember = participants.find((p) => p.user_id !== callerId);
      const isCallerStudent =
        (callerId && conv.student_id === callerId) ||
        (!conv.student_id && currentUserRole === 'student');

      const studentName =
        item.student_profile?.display_name ||
        (conv.student_id
          ? participants.find((p) => p.user_id === conv.student_id)?.display_name
          : undefined) ||
        otherMember?.display_name ||
        'Professional';
      const studentAvatar =
        item.student_profile?.avatar_path ||
        (conv.student_id
          ? participants.find((p) => p.user_id === conv.student_id)?.avatar_path
          : undefined) ||
        otherMember?.avatar_path ||
        DEFAULT_AVATAR;

      const orgName = conv.organizations?.display_name ?? 'NPO Partner';
      const orgAvatar = conv.organizations?.logo_path || '';

      let title: string;
      let avatar: string;
      let counterpartRole: 'student' | 'ngo';
      if (conv.type === 'project_group') {
        title = orgName;
        avatar = orgAvatar;
        counterpartRole = isCallerStudent ? 'ngo' : 'student';
      } else if (isCallerStudent) {
        title = orgName;
        avatar = orgAvatar;
        counterpartRole = 'ngo';
      } else {
        title = studentName;
        avatar = studentAvatar === DEFAULT_AVATAR ? '' : studentAvatar;
        counterpartRole = 'student';
      }

      const previewTime = item.latest_message?.created_at ?? conv.updated_at;
      const lastMessageText =
        item.latest_message?.encryption_version === 'signal_v1'
          ? 'Encrypted message'
          : item.latest_message?.body?.trim() ||
            (item.latest_message
              ? item.latest_message.message_type === 'image'
                ? '[Image attachment]'
                : '[File attachment]'
              : 'Open conversation to view messages');

      list.push({
        id: conv.id,
        title,
        isGroup: conv.type === 'project_group',
        avatar,
        organization: orgName,
        organizationId: conv.organization_id,
        counterpartRole,
        projectTitle: conv.projects?.title ?? 'Community Project',
        participants: participants.map((p) => ({
          id: p.user_id,
          name: p.display_name,
          role: conv.student_id && p.user_id === conv.student_id ? 'student' : 'ngo',
          avatar: p.avatar_path || DEFAULT_AVATAR,
          affiliation:
            conv.student_id && p.user_id === conv.student_id ? 'Professional' : orgName,
        })),
        otherParticipantId:
          conv.type === 'direct'
            ? isCallerStudent
              ? otherMember?.user_id ?? null
              : conv.student_id ?? otherMember?.user_id ?? null
            : otherMember?.user_id ?? null,
        messages: [],
        unreadCount: hasUnread ? 1 : 0,
        timestamp: new Date(previewTime).toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
        }),
        lastMessage: lastMessageText,
        firstChatNoticeAcknowledged: true,
      });
    }

    return list;
  },

  async createConversation(input: {
    type: 'direct' | 'project_group';
    projectId: string;
    studentId?: string | null;
  }) {
    return invokeEdgeFunction<
      { conversation: { id: string; type: string; project_id: string } },
      { type: 'direct' | 'project_group'; project_id: string; student_id?: string | null }
    >('conversation-create', {
      type: input.type,
      project_id: input.projectId,
      student_id: input.type === 'direct' ? input.studentId ?? null : undefined,
    });
  },

  async fetchMessages(
    conversationId: string,
    currentUserId: string,
    currentUserRole: 'student' | 'ngo',
    limit = 50,
  ): Promise<ChatMessage[]> {
    const params = new URLSearchParams({
      conversation_id: conversationId,
      limit: String(limit),
    });
    const res = await invokeEdgeFunction<{ messages: DbMessageRow[]; count: number }>(
      `message-list?${params.toString()}`,
      undefined,
      { method: 'GET' },
    );

    const rawRows = res.messages ?? [];
    const messages = await Promise.all(
      rawRows.map(async (m) => {
        const ui = mapDbMessageToUi(m, currentUserId, currentUserRole);
        if (m.encryption_version === 'signal_v1') {
          const dec = await e2eeService.decryptMessage(
            currentUserId,
            m.sender_id,
            m.body,
            m.encryption_version,
          );
          ui.content = dec.text;
          ui.isEncrypted = true;
          ui.decryptError = dec.decryptError;
          ui.attachmentKey = dec.attachmentKey;
        } else {
          ui.isEncrypted = false;
        }
        return ui;
      }),
    );

    // Resolve short-lived signed URLs for private 'message-attachments' bucket objects
    const storagePaths = Array.from(
      new Set(
        messages.flatMap((m) =>
          (m.attachments ?? [])
            .map((a) => a.url)
            .filter((u): u is string => !!u && !u.startsWith('http') && !u.startsWith('blob:')),
        ),
      ),
    );

    if (storagePaths.length > 0) {
      const { data: signedList } = await supabase.storage
        .from('message-attachments')
        .createSignedUrls(storagePaths, 300);

      const urlMap = new Map<string, string>();
      for (const item of signedList ?? []) {
        if (item.path && item.signedUrl) {
          urlMap.set(item.path, item.signedUrl);
        }
      }

      for (const msg of messages) {
        if (msg.attachments) {
          msg.attachments = msg.attachments.map((att) => ({
            ...att,
            url: urlMap.get(att.url) ?? att.url,
          }));
        }
      }
    }

    return messages;
  },

  async sendMessage(input: {
    conversationId: string;
    body?: string | null;
    messageType?: 'text' | 'image' | 'file' | 'system';
    replyToId?: string | null;
    clientMessageId?: string;
    encryptionVersion?: 'signal_v1' | null;
    senderDeviceId?: string | null;
  }): Promise<DbMessageRow> {
    const res = await invokeEdgeFunction<
      { message: DbMessageRow },
      {
        conversation_id: string;
        body?: string | null;
        message_type: 'text' | 'image' | 'file' | 'system';
        reply_to_id?: string | null;
        client_message_id?: string;
        encryption_version?: 'signal_v1' | null;
        sender_device_id?: string | null;
      }
    >('message-send', {
      conversation_id: input.conversationId,
      body: input.body ?? null,
      message_type: input.messageType ?? 'text',
      reply_to_id: input.replyToId ?? null,
      client_message_id: input.clientMessageId,
      ...(input.encryptionVersion ? { encryption_version: input.encryptionVersion } : {}),
      ...(input.senderDeviceId ? { sender_device_id: input.senderDeviceId } : {}),
    });
    return res.message;
  },

  async markRead(conversationId: string): Promise<string> {
    const res = await invokeEdgeFunction<{ last_read_at: string }, { conversation_id: string }>(
      'message-mark-read',
      { conversation_id: conversationId },
    );
    return res.last_read_at;
  },

  async uploadAttachmentToStorage(
    conversationId: string,
    file: File,
    encryptedBlob?: Blob,
  ): Promise<string> {
    if (file.size <= 0 || file.size > MAX_MESSAGE_ATTACHMENT_BYTES) {
      throw new Error('Attachment must be between 1 byte and 20 MiB.');
    }
    if (!ALLOWED_MESSAGE_MIME_TYPES.has(file.type)) {
      throw new Error(
        'Attachment type is not permitted. Allowed: JPEG, PNG, WEBP, PDF, TXT, or DOCX.',
      );
    }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const suffix = encryptedBlob ? '.enc' : '';
    const storagePath = `${conversationId}/${Date.now()}_${safeName}${suffix}`;
    const { error } = await supabase.storage
      .from('message-attachments')
      .upload(storagePath, encryptedBlob ?? file, { contentType: file.type, upsert: false });

    if (error) {
      throw new Error(`Attachment upload failed: ${error.message}`);
    }
    return storagePath;
  },

  async finalizeAttachment(input: {
    messageId: string;
    storagePath: string;
    originalFileName: string;
    mimeType: string;
    sizeBytes: number;
  }) {
    const res = await invokeEdgeFunction<
      { attachment: DbMessageAttachment },
      {
        message_id: string;
        storage_path: string;
        original_file_name: string;
        mime_type: string;
        size_bytes: number;
      }
    >('message-attachment-finalize', {
      message_id: input.messageId,
      storage_path: input.storagePath,
      original_file_name: input.originalFileName,
      mime_type: input.mimeType,
      size_bytes: input.sizeBytes,
    });
    return res.attachment;
  },
};
