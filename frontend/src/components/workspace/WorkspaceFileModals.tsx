import React from 'react';
import { WorkspaceFile, WorkspaceTask } from '../../types';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  RefreshCw,
  X,
} from '../ui/icons';

export interface QueuedUploadItem {
  id: string;
  file: File;
  status: 'ready' | 'uploading' | 'uploaded' | 'error';
  error?: string;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface WorkspaceFileModalsProps {
  tasks: WorkspaceTask[];
  uploadModalOpen: boolean;
  isUploading: boolean;
  uploadError: string | null;
  uploadQueue: QueuedUploadItem[];
  setUploadQueue: React.Dispatch<React.SetStateAction<QueuedUploadItem[]>>;
  uploadRelatedTaskId: string;
  setUploadRelatedTaskId: (val: string) => void;
  onCloseUpload: () => void;
  onFilesSelected: (files: FileList | null) => void;
  onStartUpload: (e: React.FormEvent) => void;
  onRetryFailed: () => void;
  canRetryFailed: boolean;
  previewFile: WorkspaceFile | null;
  onClosePreview: () => void;
  previewLoading: boolean;
  previewError: string | null;
  previewUrl: string | null;
  onDownload: (file: WorkspaceFile) => void;
}

export default function WorkspaceFileModals({
  tasks,
  uploadModalOpen,
  isUploading,
  uploadError,
  uploadQueue,
  setUploadQueue,
  uploadRelatedTaskId,
  setUploadRelatedTaskId,
  onCloseUpload,
  onFilesSelected,
  onStartUpload,
  onRetryFailed,
  canRetryFailed,
  previewFile,
  onClosePreview,
  previewLoading,
  previewError,
  previewUrl,
  onDownload,
}: WorkspaceFileModalsProps) {
  return (
    <>
      <Modal
        isOpen={uploadModalOpen}
        onClose={onCloseUpload}
        title="Upload Project Deliverables"
        description="Select one or more files (PDF, DOCX, TXT, ZIP, JPEG, PNG, or WEBP · max 50 MiB each) to store in private workspace storage."
        maxWidth="md"
      >
        <form onSubmit={onStartUpload} className="space-y-4 text-left -mt-2 text-xs">
          <div>
            <label className="font-semibold text-[#14334A] block mb-1">
              Select Files <span className="text-[#A57E59]">*</span>
            </label>
            <input
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.zip,.jpg,.jpeg,.png,.webp"
              disabled={isUploading}
              onChange={(e) => {
                onFilesSelected(e.target.files);
                e.target.value = '';
              }}
              className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
            />
            {uploadQueue.length > 0 && (
              <div className="mt-2.5 space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {uploadQueue.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-[#FAF9F6] border border-[#E5E7EB] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#14334A] truncate">{item.file.name}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {formatBytes(item.file.size)} ·{' '}
                        {item.status === 'ready' && 'Ready to upload'}
                        {item.status === 'uploading' && 'Uploading...'}
                        {item.status === 'uploaded' && (
                          <span className="text-[#16A34A] font-semibold">Uploaded</span>
                        )}
                        {item.status === 'error' && (
                          <span className="text-[#991B1B] font-semibold">
                            {item.error || 'Upload failed'}
                          </span>
                        )}
                      </p>
                    </div>
                    {!isUploading && item.status !== 'uploaded' && (
                      <button
                        type="button"
                        onClick={() =>
                          setUploadQueue((prev) => prev.filter((q) => q.id !== item.id))
                        }
                        aria-label={`Remove ${item.file.name}`}
                        className="p-1 text-[#64748B] hover:text-[#991B1B] rounded-lg cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    )}
                    {item.status === 'uploaded' && (
                      <CheckCircle2 size={15} className="text-[#16A34A] shrink-0" />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="font-semibold text-[#14334A] block mb-1">
              Related Project Task (Optional)
            </label>
            <select
              value={uploadRelatedTaskId}
              disabled={isUploading}
              onChange={(e) => setUploadRelatedTaskId(e.target.value)}
              className="w-full bg-[#FAF9F6] text-xs text-[#183047] p-2.5 rounded-xl border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
            >
              <option value="">General Project Asset</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          {uploadError && (
            <div
              role="alert"
              className="p-3 bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl text-xs text-[#991B1B] flex items-center gap-2"
            >
              <AlertTriangle size={14} className="shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          {isUploading && (
            <div className="p-3 bg-[#FAF9F6] rounded-xl border border-[#E5E7EB] space-y-1.5">
              <div className="flex justify-between font-semibold text-[#14334A]">
                <span>Uploading to private workspace storage...</span>
                <span>
                  {uploadQueue.filter((q) => q.status === 'uploaded').length} /{' '}
                  {uploadQueue.filter((q) => q.status !== 'error').length}
                </span>
              </div>
              <div className="w-full h-1.5 bg-white rounded-full overflow-hidden border border-[#E5E7EB]">
                <div
                  style={{
                    width: `${Math.round(
                      (uploadQueue.filter((q) => q.status === 'uploaded').length /
                        Math.max(1, uploadQueue.filter((q) => q.status !== 'error').length)) *
                        100,
                    )}%`,
                  }}
                  className="h-full bg-[#70A1A8] transition-all duration-300"
                />
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-[#E5E7EB] flex justify-end gap-2">
            <Button
              variant="outline-subtle"
              size="sm"
              type="button"
              disabled={isUploading}
              onClick={onCloseUpload}
            >
              Cancel
            </Button>
            {canRetryFailed && (
              <Button
                variant="outline-subtle"
                size="sm"
                type="button"
                disabled={isUploading}
                leftIcon={<RefreshCw size={13} />}
                onClick={onRetryFailed}
              >
                Retry Failed
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              type="submit"
              disabled={isUploading || !uploadQueue.some((q) => q.status === 'ready')}
            >
              {isUploading ? 'Uploading...' : 'Confirm Upload'}
            </Button>
          </div>
        </form>
      </Modal>

      {previewFile && (
        <Modal
          isOpen={true}
          onClose={onClosePreview}
          title={previewFile.name}
          description={`Uploaded by ${previewFile.uploadedBy.name} on ${previewFile.uploadDate} • ${previewFile.size}`}
          maxWidth="lg"
        >
          <div className="text-left -mt-2 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] bg-[#FAF9F6] px-3 py-2 rounded-xl border border-[#E5E7EB]">
              <span>
                Task: <strong className="text-[#14334A]">{previewFile.relatedTask || 'General Project Asset'}</strong>
              </span>
              <span>Type: <strong className="text-[#14334A]">{previewFile.fileType.toUpperCase()}</strong></span>
            </div>

            {previewLoading ? (
              <div className="p-10 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB] text-center text-[#64748B]">
                Generating secure preview link...
              </div>
            ) : previewError ? (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#FCA5A5] text-[#991B1B] flex items-center gap-2"
              >
                <AlertTriangle size={15} />
                <span>{previewError}</span>
              </div>
            ) : previewUrl && ['PNG', 'JPG', 'JPEG', 'WEBP'].includes(previewFile.fileType.toUpperCase()) ? (
              <div className="p-3 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB] flex justify-center">
                <img
                  src={previewUrl}
                  alt={previewFile.name}
                  className="max-h-96 rounded-xl object-contain"
                />
              </div>
            ) : previewUrl && ['PDF', 'TXT'].includes(previewFile.fileType.toUpperCase()) ? (
              <iframe
                src={previewUrl}
                title={previewFile.name}
                className="w-full h-96 rounded-2xl border border-[#E5E7EB] bg-white"
              />
            ) : (
              <div className="p-8 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB] text-center space-y-3">
                <div className="w-16 h-16 rounded-2xl bg-white border border-[#E5E7EB] text-[#70A1A8] flex items-center justify-center mx-auto shadow-2xs">
                  <FileText size={32} />
                </div>
                <div>
                  <strong className="block text-sm text-[#14334A]">{previewFile.name}</strong>
                  <span className="text-xs text-[#64748B]">
                    {previewFile.fileType.toUpperCase()} • {previewFile.size}
                  </span>
                </div>
                <p className="text-[11px] text-[#64748B] max-w-sm mx-auto">
                  Inline preview is available for PDF, TXT, and image files. Use Download Document to open this file locally.
                </p>
              </div>
            )}

            <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-end">
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  onDownload(previewFile);
                  onClosePreview();
                }}
                leftIcon={<Download size={14} />}
              >
                Download Document
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
