import React from 'react';
import { ChatAttachment, ChatMessage } from '../../types';
import Button from '../ui/Button';
import {
  File,
  ImageIcon,
  Paperclip,
  Send,
  X,
} from '../ui/icons';

export interface MessageComposerProps {
  stagedAttachment: ChatAttachment | null;
  onClearAttachment: () => void;
  replyingTo: ChatMessage | null;
  onClearReply: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  attachmentMenuOpen: boolean;
  setAttachmentMenuOpen: (open: boolean) => void;
  inputText: string;
  setInputText: (val: string) => void;
  onFileSelected: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onTriggerFilePicker: (accept: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: (e: React.FormEvent) => void;
}

export default function MessageComposer({
  stagedAttachment,
  onClearAttachment,
  replyingTo,
  onClearReply,
  fileInputRef,
  textareaRef,
  attachmentMenuOpen,
  setAttachmentMenuOpen,
  inputText,
  setInputText,
  onFileSelected,
  onTriggerFilePicker,
  onKeyDown,
  onSend,
}: MessageComposerProps) {
  return (
    <>
      {/* Staged Attachment Preview (Before Sending) */}
      {stagedAttachment && (
        <div className="mx-4 sm:mx-6 mb-2 p-2.5 rounded-xl bg-white border border-[#70A1A8] shadow-xs flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            {stagedAttachment.type === 'image' ? (
              <img
                src={stagedAttachment.url}
                alt="Upload preview"
                className="w-10 h-10 rounded-lg object-cover border border-[#E5E7EB]"
              />
            ) : (
              <div className="w-10 h-10 rounded-lg bg-[#EBF4F5] text-[#1E4663] flex items-center justify-center">
                <File size={18} />
              </div>
            )}
            <div className="min-w-0">
              <span className="font-bold text-[#14334A] block truncate">{stagedAttachment.name}</span>
              <span className="text-[10px] text-[#64748B]">Ready to attach • {stagedAttachment.size}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClearAttachment}
            className="text-[#94A3B8] hover:text-[#EA4335] p-1.5 rounded-lg cursor-pointer"
            title="Remove attachment"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Replying To Banner */}
      {replyingTo && (
        <div className="mx-4 sm:mx-6 mb-2 p-2.5 rounded-xl bg-white border-l-4 border-[#70A1A8] shadow-xs flex items-center justify-between text-xs">
          <div className="min-w-0 pr-2">
            <span className="font-bold text-[#70A1A8] text-[10px] block">
              Replying to {replyingTo.senderName}:
            </span>
            <p className="text-[#64748B] truncate text-xs">&quot;{replyingTo.content}&quot;</p>
          </div>
          <button
            type="button"
            onClick={onClearReply}
            className="text-[#94A3B8] hover:text-[#14334A] p-1 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Message Composer Box */}
      <div className="p-3 sm:p-4 bg-white border-t border-[#E5E7EB] shrink-0">
        <form onSubmit={onSend} className="flex items-end gap-2 relative">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={onFileSelected}
          />
          <div className="relative">
            <button
              type="button"
              onClick={() => setAttachmentMenuOpen(!attachmentMenuOpen)}
              className="p-2.5 rounded-xl text-[#64748B] hover:text-[#14334A] hover:bg-[#FAF9F6] border border-[#E5E7EB] transition-colors cursor-pointer"
              title="Add photos or project documents"
            >
              <Paperclip size={18} />
            </button>

            {attachmentMenuOpen && (
              <div className="absolute left-0 bottom-full mb-2 w-52 bg-white rounded-2xl border border-[#E5E7EB] shadow-xl p-1.5 z-30 text-xs text-[#183047] space-y-1 animate-fadeIn">
                <button
                  type="button"
                  onClick={() => onTriggerFilePicker('image/jpeg,image/png,image/webp')}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-[#FAF9F6] flex items-center gap-2.5 cursor-pointer"
                >
                  <ImageIcon size={16} className="text-[#70A1A8]" />
                  <div>
                    <strong className="block font-semibold">Upload Photo</strong>
                    <span className="text-[10px] text-[#94A3B8]">PNG, JPG, WEBP up to 20MB</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onTriggerFilePicker(
                      '.pdf,.txt,.docx,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    )
                  }
                  className="w-full text-left p-2.5 rounded-xl hover:bg-[#FAF9F6] flex items-center gap-2.5 cursor-pointer"
                >
                  <File size={16} className="text-[#836527]" />
                  <div>
                    <strong className="block font-semibold">Project Document</strong>
                    <span className="text-[10px] text-[#94A3B8]">PDF, TXT, DOCX up to 20MB</span>
                  </div>
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 bg-[#FAF9F6] border border-[#E5E7EB] focus-within:border-[#70A1A8] focus-within:ring-2 focus-within:ring-[#70A1A8]/20 rounded-2xl p-2 transition-all">
            <textarea
              ref={textareaRef}
              rows={1}
              placeholder="Type your project message... (Press Enter to send, Shift+Enter for new line)"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={onKeyDown}
              className="w-full bg-transparent text-xs sm:text-sm text-[#183047] placeholder-[#94A3B8] outline-none resize-none max-h-32 px-1 py-1"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={!inputText.trim() && !stagedAttachment}
            rightIcon={<Send size={15} />}
            className="py-2.5 px-4 sm:px-5 shadow-sm"
          >
            <span className="hidden sm:inline">Send</span>
          </Button>
        </form>
      </div>
    </>
  );
}
