import React, { useEffect, useState, useCallback } from 'react';
import {
  Conversation,
  ChatMessage,
  ChatAttachment,
  CallState,
  ProjectAssignment,
} from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { messageService } from '../../services/messageService';
import { safetyService } from '../../services/safetyService';
import AlertBanner from '../auth/AlertBanner';
import Button from '../ui/Button';
import ChatConversationsList from './ChatConversationsList';
import ChatArea from './ChatArea';
import ChatAiPanel from './ChatAiPanel';
import ChatContextPanel from './ChatContextPanel';
import CallModal from './CallModal';
import IncomingCallDialog from './IncomingCallDialog';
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

  const loadConversations = useCallback(async () => {
    if (!user?.id) {
      setConversations([]);
      setIsLoadingConvs(false);
      return;
    }
    setIsLoadingConvs(true);
    setChatError(null);
    try {
      const list = await messageService.fetchConversations();
      setConversations(list);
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
  }, [initialProjectTitle, user?.id]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const loadMessagesForConversation = useCallback(
    async (convId: string) => {
      if (!convId || !user?.id) return;
      setIsLoadingMessages(true);
      try {
        const msgs = await messageService.fetchMessages(convId, user.id, userRole);
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: msgs,
                  unreadCount: 0,
                  lastMessage:
                    msgs[msgs.length - 1]?.content ||
                    (msgs[msgs.length - 1]?.attachments?.length
                      ? `[Attachment: ${msgs[msgs.length - 1].attachments![0].name}]`
                      : c.lastMessage),
                  timestamp: msgs[msgs.length - 1]?.timestamp || c.timestamp,
                }
              : c,
          ),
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

  // Right-side Panel State: OPEN BY DEFAULT as specified in prompt
  const [isAiPanelOpen, setIsAiPanelOpen] = useState(true);
  const [rightPanelTab, setRightPanelTab] = useState<'ai' | 'context'>('ai');

  // Suggested prompt from AI to insert into composer
  const [suggestedPrompt, setSuggestedPrompt] = useState<string | null>(null);

  // Calling States
  const [callState, setCallState] = useState<CallState>({
    isOpen: false,
    type: 'audio',
    status: 'connected',
    isScreenSharing: false,
    isMuted: false,
    isVideoOff: false,
    durationSeconds: 18,
    callerName: 'Dr. Marcus Vance',
    callerAvatar:
      'https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?crop=entropy&cs=tinysrgb&fit=crop&w=240&h=240',
  });

  // Simulated Incoming Call Dialog
  const [incomingCallVisible, setIncomingCallVisible] = useState(false);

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

      const sent = await messageService.sendMessage({
        conversationId: activeConversation.id,
        body: content || null,
        messageType: msgType,
        replyToId: replyTo?.id ?? null,
        clientMessageId: crypto.randomUUID(),
      });

      if (rawFile) {
        const storagePath = await messageService.uploadAttachmentToStorage(
          activeConversation.id,
          rawFile,
        );
        await messageService.finalizeAttachment({
          messageId: sent.id,
          storagePath,
          originalFileName: rawFile.name,
          mimeType: rawFile.type || 'application/octet-stream',
          sizeBytes: rawFile.size,
        });
      }

      await loadMessagesForConversation(activeConversation.id);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setIsSending(false);
    }
  };

  // Start outgoing calls
  const handleStartAudioCall = () => {
    setCallState({
      isOpen: true,
      type: 'audio',
      status: 'connected',
      isScreenSharing: false,
      isMuted: false,
      isVideoOff: false,
      durationSeconds: 1,
      callerName: activeConversation.title,
      callerAvatar: activeConversation.avatar,
    });
  };

  const handleStartVideoCall = () => {
    setCallState({
      isOpen: true,
      type: activeConversation.isGroup ? 'group' : 'video',
      status: 'connected',
      isScreenSharing: false,
      isMuted: false,
      isVideoOff: false,
      durationSeconds: 1,
      callerName: activeConversation.title,
      callerAvatar: activeConversation.avatar,
    });
  };

  useEffect(() => {
    if (!autoStartProjectCall) return;
    handleStartVideoCall();
    onProjectCallStarted?.();
  }, [autoStartProjectCall]);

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
            onStartAudioCall={handleStartAudioCall}
            onStartVideoCall={handleStartVideoCall}
            onOpenParticipantProfile={handleOpenParticipantProfile}
            onOpenReportModal={() => setReportModalOpen(true)}
            onOpenBlockModal={() => setBlockModalOpen(true)}
            onAssignProject={() => setAssignmentDialogOpen(true)}
            onEnlargePhoto={(url, caption) => setEnlargedPhoto({ url, caption })}
            onSendMessage={(msg, atts, rep, rawFile) => void handleSendMessage(msg, atts, rep, rawFile)}
            isSending={isSending || isLoadingMessages}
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

      {/* Interactive Simulation Controls Bar for Reviewers at Base */}
      <div className="h-10 bg-white border-t border-[#E5E7EB] px-4 flex items-center justify-between text-xs text-[#64748B] shrink-0">
        <div className="flex items-center gap-2">
          <span className="font-bold text-[#14334A] hidden sm:inline">Testing Controls:</span>
          <button
            onClick={() => setIncomingCallVisible(true)}
            className="text-[11px] font-semibold text-[#70A1A8] hover:text-[#14334A] hover:underline cursor-pointer"
          >
            Simulate Incoming Call
          </button>
          <span>•</span>
          <button
            onClick={() => {
              setCallState({
                isOpen: true,
                type: 'video',
                status: 'connected',
                isScreenSharing: true,
                isMuted: false,
                isVideoOff: false,
                durationSeconds: 45,
                callerName: 'Dr. Marcus Vance',
                callerAvatar: activeConversation.avatar,
              });
            }}
            className="text-[11px] font-semibold text-[#70A1A8] hover:text-[#14334A] hover:underline cursor-pointer"
          >
            Simulate Screen Share
          </button>
          <span>•</span>
          <button
            onClick={() => {
              setCallState({
                isOpen: true,
                type: 'group',
                status: 'connected',
                isScreenSharing: false,
                isMuted: false,
                isVideoOff: false,
                durationSeconds: 120,
              });
            }}
            className="text-[11px] font-semibold text-[#70A1A8] hover:text-[#14334A] hover:underline cursor-pointer"
          >
            Simulate Team Group Call
          </button>
        </div>

        <div className="flex items-center gap-3">
          {onOpenWorkspace && (
            <button
              onClick={onOpenWorkspace}
              className="text-[11px] font-bold text-[#836527] hover:underline cursor-pointer flex items-center gap-1"
            >
              <span>Project Workspace →</span>
            </button>
          )}
          <span>•</span>
          <button
            onClick={() => setRightPanelTab(rightPanelTab === 'ai' ? 'context' : 'ai')}
            className="text-[11px] font-semibold text-[#14334A] hover:text-[#70A1A8] cursor-pointer"
          >
            {rightPanelTab === 'ai' ? 'Context' : 'AI'}
          </button>
          <span>•</span>
          <button
            onClick={onNavigateFeed}
            className="text-[11px] font-bold text-[#14334A] hover:underline cursor-pointer"
          >
            Feed
          </button>
        </div>
      </div>

      {/* Active Call Overlay Modal */}
      <CallModal
        callState={callState}
        onClose={() => setCallState((prev) => ({ ...prev, isOpen: false }))}
        onToggleMute={() => setCallState((prev) => ({ ...prev, isMuted: !prev.isMuted }))}
        onToggleVideo={() => setCallState((prev) => ({ ...prev, isVideoOff: !prev.isVideoOff }))}
        onToggleScreenShare={() =>
          setCallState((prev) => ({ ...prev, isScreenSharing: !prev.isScreenSharing }))
        }
        projectName={activeConversation.projectTitle}
      />

      {/* Simulated Incoming Call Notification */}
      {incomingCallVisible && (
        <IncomingCallDialog
          callerName={activeConversation.title}
          callerAvatar={activeConversation.avatar}
          callType="video"
          projectName={activeConversation.projectTitle}
          onAccept={() => {
            setIncomingCallVisible(false);
            handleStartVideoCall();
          }}
          onDecline={() => setIncomingCallVisible(false)}
        />
      )}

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
