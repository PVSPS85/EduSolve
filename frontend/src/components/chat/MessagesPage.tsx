import React, { useEffect, useState, useCallback } from 'react';
import {
  Conversation,
  ChatMessage,
  ChatAttachment,
  ProjectAssignment,
} from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { e2eeService } from '../../services/e2eeService';
import {
  mapRealtimeMessageToUi,
  messageService,
  RealtimeMessagePayload,
} from '../../services/messageService';
import { safetyService } from '../../services/safetyService';
import AlertBanner from "../ui/AlertBanner";
import Button from '../ui/Button';
import ChatConversationsList from './ChatConversationsList';
import ChatArea from './ChatArea';
import ChatAiPanel from './ChatAiPanel';
import ChatContextPanel from './ChatContextPanel';
import { ReportModal, BlockModal, PhotoEnlargeModal } from './SafetyModals';
import AssignProjectDialog from './AssignProjectDialog';

export interface MessagesPageProps {
  userRole: 'student' | 'ngo';
  onToggleRole: () => void;
  onNavigateFeed: () => void;
  onOpenStudentProfile?: (studentName?: string) => void;
  onOpenNgoProfile?: (orgName?: string) => void;
  onOpenWorkspace?: () => void;
  onProjectAssigned?: (assignment: ProjectAssignment) => void;
  autoStartProjectCall?: boolean;
  onProjectCallStarted?: () => void;
  initialProjectTitle?: string;
}

export default function MessagesPage({
  userRole,
  onToggleRole,
  onNavigateFeed,
  onOpenStudentProfile,
  onOpenNgoProfile,
  onOpenWorkspace,
  onProjectAssigned,
  autoStartProjectCall = false,
  onProjectCallStarted,
  initialProjectTitle,
}: MessagesPageProps) {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string>('');
  const [isLoadingConvs, setIsLoadingConvs] = useState<boolean>(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState<boolean>(false);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<'connected' | 'reconnecting' | 'disconnected'>('connected');
  const hadConnectionDropRef = React.useRef(false);
  const selectedConversationIdRef = React.useRef(selectedConversationId);
  selectedConversationIdRef.current = selectedConversationId;

  const loadConversations = useCallback(async () => {
    if (!user?.id) {
      setConversations([]);
      setIsLoadingConvs(false);
      return;
    }
    setIsLoadingConvs(true);
    setChatError(null);
    try {
      const list = await messageService.fetchConversations(user.id, userRole);
      setConversations((prev) => {
        const prevMap = new Map(prev.map((c) => [c.id, c]));
        return list.map((item) => {
          const existing = prevMap.get(item.id);
          if (!existing || existing.messages.length === 0) return item;
          return {
            ...item,
            messages: existing.messages,
          };
        });
      });
      setSelectedConversationId((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        const matched = initialProjectTitle
          ? list.find((c) => c.projectTitle === initialProjectTitle)
          : undefined;
        return matched?.id || list[0]?.id || '';
      });
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to load conversations.');
    } finally {
      setIsLoadingConvs(false);
    }
  }, [initialProjectTitle, user?.id, userRole]);

  useEffect(() => {
    if (user?.id) {
      void e2eeService.ensureDeviceRegistered(user.id).catch(() => {});
    }
  }, [user?.id]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const loadMessagesForConversation = useCallback(
    async (convId: string) => {
      if (!convId || !user?.id) return;
      setIsLoadingMessages(true);
      setChatError(null);
      try {
        const msgs = await messageService.fetchMessages(convId, user.id, userRole);
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== convId) return c;
            // Preserve any newer realtime messages that arrived while fetchMessages was in flight
            const fetchedIds = new Set(msgs.map((m) => m.id));
            const extraRealtime = c.messages.filter((m) => !fetchedIds.has(m.id));
            const merged = [...msgs, ...extraRealtime];
            const last = merged[merged.length - 1];
            return {
              ...c,
              messages: merged,
              unreadCount: 0,
              lastMessage:
                last?.content ||
                (last?.attachments?.length
                  ? `[Attachment: ${last.attachments[0].name}]`
                  : c.lastMessage),
              timestamp: last?.timestamp || c.timestamp,
            };
          }),
        );
        await messageService.markRead(convId).catch(() => {});
      } catch (err) {
        setChatError(err instanceof Error ? err.message : 'Unable to load messages.');
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [user?.id, userRole],
  );

  useEffect(() => {
    if (selectedConversationId) {
      void loadMessagesForConversation(selectedConversationId);
    }
  }, [selectedConversationId, loadMessagesForConversation]);

  // Supabase Realtime subscriptions: new messages, conversation list previews, unread counts & read receipts
  useEffect(() => {
    if (!user?.id) return;
    let isCleaningUp = false;

    const channel = supabase
      .channel(`messaging:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
        },
        (payload) => {
          const row = payload.new as RealtimeMessagePayload & {
            encryption_version?: string | null;
          };
          if (!row || row.deleted_at) return;

          const activeId = selectedConversationIdRef.current;
          const isForActive = row.conversation_id === activeId;
          const isEncrypted = row.encryption_version === 'signal_v1';
          let foundConversation = false;

          setConversations((prev) =>
            prev.map((conv) => {
              if (conv.id !== row.conversation_id) return conv;
              foundConversation = true;
              const alreadyExists = conv.messages.some((m) => m.id === row.id);
              const mapped = mapRealtimeMessageToUi(row, user.id, userRole, conv.participants);
              if (isEncrypted) {
                mapped.content = 'Decrypting...';
                mapped.isEncrypted = true;
              } else {
                mapped.isEncrypted = false;
              }
              const nextMessages = isForActive
                ? alreadyExists
                  ? conv.messages.map((m) => (m.id === row.id ? { ...m, ...mapped, attachments: m.attachments } : m))
                  : [...conv.messages, mapped]
                : conv.messages;

              const previewText = isEncrypted
                ? 'Encrypted message'
                : row.body?.trim() ||
                  (row.message_type === 'image' ? '[Image attachment]' : '[File attachment]');

              return {
                ...conv,
                messages: nextMessages,
                lastMessage: previewText,
                timestamp: mapped.timestamp,
                unreadCount: isForActive
                  ? 0
                  : row.sender_id !== user.id
                    ? conv.unreadCount + 1
                    : conv.unreadCount,
              };
            }),
          );

          if (isEncrypted && isForActive) {
            void e2eeService
              .decryptMessage(user.id, row.sender_id, row.body, row.encryption_version)
              .then((dec) => {
                setConversations((prev) =>
                  prev.map((conv) =>
                    conv.id !== row.conversation_id
                      ? conv
                      : {
                          ...conv,
                          messages: conv.messages.map((m) =>
                            m.id === row.id
                              ? {
                                  ...m,
                                  content: dec.text,
                                  isEncrypted: true,
                                  decryptError: dec.decryptError,
                                  attachmentKey: dec.attachmentKey,
                                }
                              : m,
                          ),
                        },
                  ),
                );
              });
          }

          if (!foundConversation) {
            void loadConversations();
          }

          if (isForActive) {
            if (row.message_type === 'image' || row.message_type === 'file') {
              void loadMessagesForConversation(row.conversation_id);
            } else if (row.sender_id !== user.id) {
              void messageService.markRead(row.conversation_id).catch(() => {});
            }
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
        },
        (payload) => {
          const row = payload.new as RealtimeMessagePayload;
          if (!row) return;
          setConversations((prev) =>
            prev.map((conv) => {
              if (conv.id !== row.conversation_id) return conv;
              if (row.deleted_at) {
                return {
                  ...conv,
                  messages: conv.messages.filter((m) => m.id !== row.id),
                };
              }
              return {
                ...conv,
                messages: conv.messages.map((m) =>
                  m.id === row.id ? { ...m, content: row.body ?? m.content } : m,
                ),
              };
            }),
          );
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'conversation_members',
        },
        (payload) => {
          const row = payload.new as {
            conversation_id: string;
            user_id: string;
            last_read_at: string | null;
          };
          if (!row) return;
          if (row.user_id === user.id && row.last_read_at) {
            setConversations((prev) =>
              prev.map((conv) =>
                conv.id === row.conversation_id ? { ...conv, unreadCount: 0 } : conv,
              ),
            );
          }
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected');
          if (hadConnectionDropRef.current) {
            hadConnectionDropRef.current = false;
            void loadConversations();
            if (selectedConversationIdRef.current) {
              void loadMessagesForConversation(selectedConversationIdRef.current);
            }
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          if (!isCleaningUp) {
            hadConnectionDropRef.current = true;
            setRealtimeStatus('reconnecting');
          }
        } else if (status === 'CLOSED') {
          if (!isCleaningUp) {
            hadConnectionDropRef.current = true;
            setRealtimeStatus('disconnected');
          }
        }
      });

    const handleOnline = () => {
      void loadConversations();
      if (selectedConversationIdRef.current) {
        void loadMessagesForConversation(selectedConversationIdRef.current);
      }
    };
    window.addEventListener('online', handleOnline);

    return () => {
      isCleaningUp = true;
      window.removeEventListener('online', handleOnline);
      void supabase.removeChannel(channel);
    };
  }, [user?.id, userRole, loadConversations, loadMessagesForConversation]);

  // Right-side Panel State: OPEN BY DEFAULT as specified in prompt
  const [isAiPanelOpen, setIsAiPanelOpen] = useState(true);
  const [rightPanelTab, setRightPanelTab] = useState<'ai' | 'context'>('ai');

  // Suggested prompt from AI to insert into composer
  const [suggestedPrompt, setSuggestedPrompt] = useState<string | null>(null);

  // Safety Modals
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);
  const [activeOtherUserId, setActiveOtherUserId] = useState<string | null>(null);
  const [isUpdatingBlock, setIsUpdatingBlock] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);
  const [enlargedPhoto, setEnlargedPhoto] = useState<{ url: string; caption?: string } | null>(null);
  const [assignmentDialogOpen, setAssignmentDialogOpen] = useState(false);

  const loadBlockedUsers = useCallback(async () => {
    if (!user?.id) return;
    try {
      const ids = await safetyService.fetchBlockedUserIds();
      setBlockedUserIds(ids);
    } catch {
      // Non-fatal: keep existing state
    }
  }, [user?.id]);

  useEffect(() => {
    void loadBlockedUsers();
  }, [loadBlockedUsers]);

  useEffect(() => {
    let active = true;
    const convId = selectedConversationId;
    if (!convId || !user?.id) {
      setActiveOtherUserId(null);
      return;
    }
    safetyService
      .fetchOtherConversationParticipant(convId, user.id)
      .then((id) => {
        if (active) setActiveOtherUserId(id);
      })
      .catch(() => {
        if (active) setActiveOtherUserId(null);
      });
    return () => {
      active = false;
    };
  }, [selectedConversationId, user?.id]);

  const isOtherUserBlocked = !!activeOtherUserId && blockedUserIds.includes(activeOtherUserId);

  // Mobile layout drawer states ('list' | 'chat')
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('chat');

  // Currently selected conversation object
  const activeConversation =
    conversations.find((c) => c.id === selectedConversationId) || conversations[0];

  // Send message handler (backed by message-send & message-attachment-finalize)
  const handleSendMessage = async (
    content: string,
    attachments?: ChatAttachment[],
    replyTo?: any,
    rawFile?: File,
  ) => {
    if (!activeConversation || !user?.id || isSending) return;
    setIsSending(true);
    setChatError(null);
    try {
      const msgType: 'text' | 'image' | 'file' =
        !content && rawFile
          ? rawFile.type.startsWith('image/')
            ? 'image'
            : 'file'
          : 'text';

      const participantIds = activeConversation.participants
        .map((p) => p.id)
        .filter((id) => id && id !== user.id);

      let encryptedAttachment: { blob: Blob; keyMeta: any } | null = null;
      const { data: recipientDevices } =
        participantIds.length > 0
          ? await supabase
              .from('user_e2ee_devices')
              .select('user_id, device_id')
              .in('user_id', participantIds)
          : { data: [] };

      const canEncryptE2EE = (recipientDevices ?? []).length > 0;

      if (rawFile && canEncryptE2EE) {
        const encFile = await e2eeService.encryptAttachmentFile(rawFile);
        encryptedAttachment = { blob: encFile.encryptedBlob, keyMeta: encFile.keyMeta };
      }

      let bodyToSend: string | null = content || null;
      let encryptionVersion: 'signal_v1' | null = null;
      let senderDeviceId: string | null = null;

      if (canEncryptE2EE) {
        const encrypted = await e2eeService.encryptMessage(
          user.id,
          [user.id, ...participantIds],
          {
            text: content || '',
            ...(encryptedAttachment ? { attachmentKey: encryptedAttachment.keyMeta } : {}),
          },
        );
        bodyToSend = encrypted.body;
        encryptionVersion = encrypted.encryptionVersion;
        senderDeviceId = encrypted.senderDeviceId;
      }

      const sent = await messageService.sendMessage({
        conversationId: activeConversation.id,
        body: bodyToSend,
        messageType: msgType,
        replyToId: replyTo?.id ?? null,
        clientMessageId: crypto.randomUUID(),
        encryptionVersion,
        senderDeviceId,
      });

      if (rawFile) {
        const storagePath = await messageService.uploadAttachmentToStorage(
          activeConversation.id,
          rawFile,
          encryptedAttachment?.blob,
        );
        await messageService.finalizeAttachment({
          messageId: sent.id,
          storagePath,
          originalFileName: rawFile.name,
          mimeType: rawFile.type || 'application/octet-stream',
          sizeBytes: encryptedAttachment ? encryptedAttachment.blob.size : rawFile.size,
        });
      }

      await loadMessagesForConversation(activeConversation.id);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setIsSending(false);
    }
  };

  // Profile navigation handler
  const handleOpenParticipantProfile = () => {
    if (activeConversation.isGroup) {
      if (onOpenNgoProfile) onOpenNgoProfile(activeConversation.organization);
    } else if (userRole === 'student') {
      if (onOpenNgoProfile) onOpenNgoProfile(activeConversation.organization || activeConversation.title);
    } else {
      if (onOpenStudentProfile) onOpenStudentProfile(activeConversation.title);
    }
  };

  if (isLoadingConvs) {
    return (
      <div className="h-screen w-full bg-[#FAF9F6] text-[#183047] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#14334A]/20 border-t-[#14334A] rounded-full animate-spin mx-auto" />
          <p className="text-sm text-[#64748B]">Loading conversations...</p>
        </div>
      </div>
    );
  }

  if (!activeConversation) {
    return (
      <div className="h-screen w-full bg-[#FAF9F6] text-[#183047] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-[#E5E7EB] p-8 text-center space-y-4 shadow-xs">
          {chatError && <AlertBanner type="error" message={chatError} />}
          <h2 className="text-lg font-bold text-[#14334A]">No Conversations Yet</h2>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Direct conversations are created automatically when you apply to a project or get assigned to a project workspace.
          </p>
          <div className="flex justify-center gap-2">
            <Button variant="outline-subtle" size="sm" onClick={() => void loadConversations()}>
              Refresh
            </Button>
            <Button variant="primary" size="sm" onClick={onNavigateFeed}>
              Explore Projects
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-full bg-[#FAF9F6] text-[#183047] flex flex-col overflow-hidden selection:bg-[#EDD7AE] selection:text-[#14334A]">
      {realtimeStatus !== 'connected' && (
        <div className="px-4 pt-2 bg-[#FAF9F6]">
          <AlertBanner
            type="warning"
            message={
              realtimeStatus === 'reconnecting'
                ? 'Reconnecting to live messaging...'
                : 'Live messaging disconnected. Reconnecting automatically...'
            }
          />
        </div>
      )}
      {chatError && (
        <div className="px-4 pt-2 bg-[#FAF9F6]">
          <AlertBanner type="error" message={chatError} />
        </div>
      )}
      
      {/* Three-Column Main Container (~1440px desktop frame) */}
      <div className="flex-1 flex overflow-hidden w-full max-w-[1536px] mx-auto border-x border-[#E5E7EB] shadow-xs">
        
        {/* ========================================================= */}
        {/* COLUMN 1: LEFT CONVERSATIONS LIST */}
        {/* ========================================================= */}
        <div className={`h-full ${mobileView === 'chat' ? 'hidden md:flex' : 'flex w-full'}`}>
          <ChatConversationsList
            conversations={conversations}
            selectedConversationId={selectedConversationId}
            onSelectConversation={(id) => {
              setSelectedConversationId(id);
              setMobileView('chat');
            }}
            userRole={userRole}
            onToggleRole={onToggleRole}
            onNavigateFeed={onNavigateFeed}
          />
        </div>

        {/* ========================================================= */}
        {/* COLUMN 2: CENTER ACTIVE CHAT AREA */}
        {/* ========================================================= */}
        <div className={`h-full flex-1 flex flex-col min-w-0 ${mobileView === 'list' ? 'hidden md:flex' : 'flex'}`}>
          <ChatArea
            conversation={activeConversation}
            userRole={userRole}
            isAiPanelOpen={isAiPanelOpen}
            onToggleAiPanel={() => setIsAiPanelOpen(!isAiPanelOpen)}
            onOpenParticipantProfile={handleOpenParticipantProfile}
            onOpenReportModal={() => setReportModalOpen(true)}
            onOpenBlockModal={() => setBlockModalOpen(true)}
            onAssignProject={() => setAssignmentDialogOpen(true)}
            onEnlargePhoto={(url, caption) => setEnlargedPhoto({ url, caption })}
            onSendMessage={(msg, atts, rep, rawFile) => void handleSendMessage(msg, atts, rep, rawFile)}
            isSending={isSending}
            isLoadingMessages={isLoadingMessages}
            suggestedPromptToInsert={suggestedPrompt}
            onClearSuggestedPrompt={() => setSuggestedPrompt(null)}
          />
        </div>

        {/* ========================================================= */}
        {/* COLUMN 3: RIGHT AI ASSISTANT / CONTEXT PANEL (OPEN BY DEFAULT) */}
        {/* ========================================================= */}
        {isAiPanelOpen && (
          <div className="h-full hidden lg:flex shrink-0">
            {rightPanelTab === 'ai' ? (
              <ChatAiPanel
                conversation={activeConversation}
                userRole={userRole}
                onClose={() => setIsAiPanelOpen(false)}
                onInsertSuggestedQuestion={(q) => {
                  setSuggestedPrompt(q);
                }}
              />
            ) : (
              <ChatContextPanel
                conversation={activeConversation}
                onClose={() => setIsAiPanelOpen(false)}
                onOpenAiPanel={() => setRightPanelTab('ai')}
                onSelectParticipantProfile={(p) => {
                  if (p.role === 'student') {
                    onOpenStudentProfile?.(p.name);
                  } else {
                    onOpenNgoProfile?.(p.name);
                  }
                }}
                onOpenReportModal={() => setReportModalOpen(true)}
              />
            )}
          </div>
        )}

      </div>

      {/* Quick Navigation Footer */}
      <div className="h-10 bg-white border-t border-[#E5E7EB] px-4 flex items-center justify-end text-xs text-[#64748B] shrink-0">
        <div className="flex items-center gap-3">
          {onOpenWorkspace && (
            <>
              <button
                onClick={onOpenWorkspace}
                className="text-[11px] font-bold text-[#836527] hover:underline cursor-pointer flex items-center gap-1"
              >
                <span>Project Workspace →</span>
              </button>
              <span>•</span>
            </>
          )}
          <button
            onClick={() => setRightPanelTab(rightPanelTab === 'ai' ? 'context' : 'ai')}
            className="text-[11px] font-semibold text-[#14334A] hover:text-[#70A1A8] cursor-pointer"
          >
            {rightPanelTab === 'ai' ? 'Context' : 'AI'}
          </button>
        </div>
      </div>

      {/* Report User Modal */}
      <ReportModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        reportedName={activeConversation.title}
        conversationId={activeConversation.id}
        targetUserId={activeOtherUserId}
      />

      {/* Block / Unblock User Modal */}
      <BlockModal
        isOpen={blockModalOpen}
        onClose={() => {
          setBlockError(null);
          setBlockModalOpen(false);
        }}
        userName={activeConversation.title}
        isBlocked={isOtherUserBlocked}
        isSubmitting={isUpdatingBlock}
        error={blockError}
        onConfirmBlock={async () => {
          if (isUpdatingBlock) return;
          if (!activeOtherUserId) {
            setBlockError('Unable to identify the other participant in this conversation.');
            return;
          }
          setIsUpdatingBlock(true);
          setBlockError(null);
          try {
            if (isOtherUserBlocked) {
              await safetyService.unblockUser(activeOtherUserId);
            } else {
              await safetyService.blockUser(
                activeOtherUserId,
                'Blocked via conversation safety controls.',
              );
            }
            await loadBlockedUsers();
            setBlockModalOpen(false);
          } catch (err) {
            setBlockError(
              err instanceof Error
                ? err.message
                : 'Unable to update block status. Please try again.',
            );
          } finally {
            setIsUpdatingBlock(false);
          }
        }}
      />

      {/* Enlarged Photo Modal */}
      {enlargedPhoto && (
        <PhotoEnlargeModal
          isOpen={true}
          onClose={() => setEnlargedPhoto(null)}
          imageUrl={enlargedPhoto.url}
          caption={enlargedPhoto.caption}
        />
      )}

      <AssignProjectDialog
        isOpen={assignmentDialogOpen}
        conversation={activeConversation}
        onClose={() => setAssignmentDialogOpen(false)}
        onAssigned={(assignment) => onProjectAssigned?.(assignment)}
        onOpenWorkspace={() => {
          setAssignmentDialogOpen(false);
          onOpenWorkspace?.();
        }}
      />

    </div>
  );
}
