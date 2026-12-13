import { supabase } from '../lib/supabase';
import { invokeEdgeFunction } from './api';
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
  async fetchConversations(): Promise<Conversation[]> {
    const res = await invokeEdgeFunction<{ conversations: DbConversationListItem[] }>(
      'conversation-list',
      undefined,
      { method: 'GET' },
    );

    const list: Conversation[] = [];
    for (const item of res.conversations ?? []) {
      const conv = item.conversation;
      if (!conv) continue;
      const lastRead = item.membership.last_read_at
        ? new Date(item.membership.last_read_at).getTime()
        : 0;
      const updated = new Date(conv.updated_at).getTime();
      const hasUnread = updated > lastRead;

      list.push({
        id: conv.id,
        title:
          conv.type === 'project_group'
            ? `${conv.projects?.title ?? 'Project'} (Team)`
            : conv.organizations?.display_name ?? 'Project Discussion',
        isGroup: conv.type === 'project_group',
        avatar: conv.organizations?.logo_path || conv.projects?.cover_image_path || DEFAULT_AVATAR,
        organization: conv.organizations?.display_name ?? 'Community Partner',
        projectTitle: conv.projects?.title ?? 'Community Project',
        participants: [],
        messages: [],
        unreadCount: hasUnread ? 1 : 0,
        timestamp: new Date(conv.updated_at).toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
        }),
        lastMessage: 'Open conversation to view messages',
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

    const messages = (res.messages ?? []).map((m) =>
      mapDbMessageToUi(m, currentUserId, currentUserRole),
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
  }): Promise<DbMessageRow> {
    const res = await invokeEdgeFunction<
      { message: DbMessageRow },
      {
        conversation_id: string;
        body?: string | null;
        message_type: 'text' | 'image' | 'file' | 'system';
        reply_to_id?: string | null;
        client_message_id?: string;
      }
    >('message-send', {
      conversation_id: input.conversationId,
      body: input.body ?? null,
      message_type: input.messageType ?? 'text',
      reply_to_id: input.replyToId ?? null,
      client_message_id: input.clientMessageId,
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

  async uploadAttachmentToStorage(conversationId: string, file: File): Promise<string> {
    if (file.size <= 0 || file.size > MAX_MESSAGE_ATTACHMENT_BYTES) {
      throw new Error('Attachment must be between 1 byte and 20 MiB.');
    }
    if (!ALLOWED_MESSAGE_MIME_TYPES.has(file.type)) {
      throw new Error(
        'Attachment type is not permitted. Allowed: JPEG, PNG, WEBP, PDF, TXT, or DOCX.',
      );
    }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${conversationId}/${Date.now()}_${safeName}`;
    const { error } = await supabase.storage
      .from('message-attachments')
      .upload(storagePath, file, { contentType: file.type, upsert: false });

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
