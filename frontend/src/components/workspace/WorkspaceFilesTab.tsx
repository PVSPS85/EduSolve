import React, { useEffect, useState } from 'react';
import { WorkspaceFile, WorkspaceTask } from '../../types';
import { workspaceService } from '../../services/workspaceService';
import Button from '../ui/Button';
import WorkspaceFileModals, { QueuedUploadItem } from './WorkspaceFileModals';
import {
  Folder,
  FileText,
  Upload,
  Download,
  Eye,
  CheckCircle2,
  ShieldCheck,
  Search,
  RefreshCw,
  X,
  AlertTriangle,
} from "../ui/icons";

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MAX_FILE_SIZE_BYTES = 52428800; // 50 MiB



function validateFileForWorkspace(file: File): string | null {
  if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
    return 'File size must be between 1 byte and 50 MiB.';
  }
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return 'Unsupported file type. Allowed: PDF, DOCX, TXT, ZIP, JPEG, PNG, or WEBP.';
  }
  return null;
}

export interface WorkspaceFilesTabProps {
  files: WorkspaceFile[];
  tasks: WorkspaceTask[];
  userRole: 'student' | 'ngo';
  onUploadFile: (file: File, relatedTaskId?: string | null) => Promise<void>;
  onDownloadFile: (file: WorkspaceFile) => Promise<void>;
  onDeleteFile?: (fileId: string) => void;
}

export default function WorkspaceFilesTab({
  files,
  tasks,
  onUploadFile,
  onDownloadFile,
}: WorkspaceFilesTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [fileTypeFilter, setFileTypeFilter] = useState('all');

  // Modals state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<WorkspaceFile | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [downloadToast, setDownloadToast] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Upload modal form state (multi-file queue)
  const [uploadQueue, setUploadQueue] = useState<QueuedUploadItem[]>([]);
  const [uploadRelatedTaskId, setUploadRelatedTaskId] = useState<string>('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!previewFile) {
      setPreviewUrl(null);
      setPreviewError(null);
      setPreviewLoading(false);
      return;
    }
    const ext = previewFile.fileType.toUpperCase();
    const supportsInline = ['PDF', 'TXT', 'PNG', 'JPG', 'JPEG', 'WEBP'].includes(ext);
    if (!supportsInline || !previewFile.downloadUrl) {
      setPreviewUrl(null);
      setPreviewError(null);
      setPreviewLoading(false);
      return;
    }
    let active = true;
    setPreviewLoading(true);
    setPreviewError(null);
    workspaceService
      .getWorkspaceFileSignedUrl(previewFile.downloadUrl)
      .then((url) => {
        if (active) setPreviewUrl(url);
      })
      .catch((err) => {
        if (active) {
          setPreviewError(
            err instanceof Error ? err.message : 'Unable to load secure file preview.',
          );
        }
      })
      .finally(() => {
        if (active) setPreviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [previewFile]);

  const filteredFiles = files.filter((f) => {
    if (fileTypeFilter !== 'all' && f.fileType.toLowerCase() !== fileTypeFilter.toLowerCase()) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = f.name.toLowerCase().includes(q);
      const matchUploader = f.uploadedBy.name.toLowerCase().includes(q);
      const matchTask = f.relatedTask?.toLowerCase().includes(q);
      if (!matchName && !matchUploader && !matchTask) return false;
    }
    return true;
  });

  const handleDownload = async (file: WorkspaceFile) => {
    setActionError(null);
    setDownloadToast(`Preparing secure download for ${file.name}...`);
    try {
      await onDownloadFile(file);
      setTimeout(() => setDownloadToast(null), 2500);
    } catch (err) {
      setDownloadToast(null);
      setActionError(err instanceof Error ? err.message : 'Unable to download file.');
    }
  };

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    const nextItems: QueuedUploadItem[] = Array.from(fileList).map((file, idx) => {
      const validationError = validateFileForWorkspace(file);
      return {
        id: `${file.name}-${file.size}-${Date.now()}-${idx}`,
        file,
        status: validationError ? 'error' : 'ready',
        error: validationError ?? undefined,
      };
    });
    setUploadQueue((prev) => {
      const existingKeys = new Set(prev.map((item) => `${item.file.name}-${item.file.size}`));
      const unique = nextItems.filter(
        (item) => !existingKeys.has(`${item.file.name}-${item.file.size}`),
      );
      return [...prev, ...unique];
    });
  };

  const runUploadQueue = async (onlyFailed = false) => {
    if (isUploading) return;
    const targets = uploadQueue.filter((item) =>
      onlyFailed
        ? item.status === 'error' && !validateFileForWorkspace(item.file)
        : item.status === 'ready',
    );
    if (targets.length === 0) {
      setUploadError('Please select at least one valid file to upload.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    let successCount = 0;
    let failCount = 0;

    for (const target of targets) {
      setUploadQueue((prev) =>
        prev.map((item) =>
          item.id === target.id ? { ...item, status: 'uploading', error: undefined } : item,
        ),
      );
      try {
        await onUploadFile(target.file, uploadRelatedTaskId || null);
        successCount += 1;
        setUploadQueue((prev) =>
          prev.map((item) => (item.id === target.id ? { ...item, status: 'uploaded' } : item)),
        );
      } catch (err) {
        failCount += 1;
        const msg = err instanceof Error ? err.message : 'Upload failed.';
        setUploadQueue((prev) =>
          prev.map((item) =>
            item.id === target.id ? { ...item, status: 'error', error: msg } : item,
          ),
        );
      }
    }

    setIsUploading(false);

    if (failCount === 0 && successCount > 0) {
      setUploadModalOpen(false);
      setUploadQueue([]);
      setUploadRelatedTaskId('');
      setDownloadToast(
        successCount === 1
          ? `Uploaded ${targets[0].file.name} to workspace.`
          : `Uploaded ${successCount} files to workspace.`,
      );
      setTimeout(() => setDownloadToast(null), 3000);
    } else if (failCount > 0) {
      setUploadError(
        `${failCount} file${failCount === 1 ? '' : 's'} failed to upload. Review errors below and retry.`,
      );
    }
  };

  const handleStartUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    await runUploadQueue(false);
  };

  const fileTypeBadge = (type: string) => {
    const t = type.toUpperCase();
    let color = 'bg-[#FAF9F6] text-[#64748B] border-[#E5E7EB]';
    if (t === 'PDF') color = 'bg-[#FEF2F2] text-[#991B1B] border-[#FCA5A5]';
    if (t === 'FIG') color = 'bg-[#FDF2F8] text-[#9D174D] border-[#FBCFE8]';
    if (t === 'DOCX') color = 'bg-[#EBF4F5] text-[#1E4663] border-[#70A1A8]/40';
    if (t === 'ZIP') color = 'bg-[#FAF3E5] text-[#836527] border-[#EDD7AE]';

    return (
      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${color}`}>
        {t}
      </span>
    );
  };

  return (
    <div className="space-y-6 text-left py-6">
      
      {/* Download toast notification */}
      {downloadToast && (
        <div className="bg-[#14334A] text-white p-3 px-4 rounded-2xl text-xs flex items-center justify-between shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <Download size={14} className="text-[#EDD7AE]" />
            <span>{downloadToast}</span>
          </div>
          <span className="text-[10px] text-white/60">Private Workspace Storage</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FCA5A5] text-[#991B1B] p-3 px-4 rounded-2xl text-xs flex items-center gap-2"
        >
          <AlertTriangle size={14} />
          <span>{actionError}</span>
        </div>
      )}

      {/* 1. Top Controls Bar */}
      <div className="bg-white rounded-3xl border border-[#E5E7EB] p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        
        {/* Search & Type Filter */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[220px] flex-1 sm:flex-none">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]">
              <Search size={15} />
            </span>
            <input
              type="text"
              placeholder="Search files by name or task..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] placeholder-[#94A3B8] rounded-xl pl-9 pr-3 py-2 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none"
            />
          </div>

          <select
            value={fileTypeFilter}
            onChange={(e) => setFileTypeFilter(e.target.value)}
            className="bg-[#FAF9F6] text-xs font-semibold text-[#183047] rounded-xl px-3 py-2 border border-[#E5E7EB] focus:border-[#70A1A8] outline-none cursor-pointer"
          >
            <option value="all">All File Types</option>
            <option value="pdf">PDF Documents</option>
            <option value="docx">Word Specs (.docx)</option>
            <option value="txt">Text Files (.txt)</option>
            <option value="zip">Handover Archives (.zip)</option>
            <option value="png">PNG Images (.png)</option>
            <option value="jpg">JPEG Images (.jpg)</option>
            <option value="webp">WEBP Images (.webp)</option>
          </select>
        </div>

        {/* Upload Action Button */}
        <div className="flex items-center gap-3">
          <Button
            variant="primary"
            size="sm"
            onClick={() => setUploadModalOpen(true)}
            leftIcon={<Upload size={14} />}
            className="text-xs shadow-xs"
          >
            Upload File
          </Button>
        </div>

      </div>

      {/* Security Privacy Notice Badge */}
      <div className="bg-[#FAF9F6] border border-[#E5E7EB] rounded-2xl p-3 px-4 flex items-center justify-between text-xs text-[#64748B]">
        <div className="flex items-center gap-2">
          <ShieldCheck size={16} className="text-[#70A1A8] shrink-0" />
          <span>
            <strong>Workspace Security:</strong> Project deliverables and files are restricted exclusively to approved team members and NPO coordinators.
          </span>
        </div>
        <span className="text-[10px] font-mono text-[#94A3B8] hidden sm:inline">
          {filteredFiles.length} Authorized Files
        </span>
      </div>

      {/* 2. Files List Table (Desktop) / Cards (Mobile) */}
      <div className="bg-white rounded-3xl border border-[#E5E7EB] shadow-[0_4px_24px_rgba(20,51,74,0.04)] overflow-hidden">
        
        {/* DESKTOP TABLE */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left text-xs divide-y divide-[#E5E7EB]">
            <thead className="bg-[#FAF9F6] text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              <tr>
                <th scope="col" className="py-3.5 pl-6 pr-4 font-bold">
                  File Name
                </th>
                <th scope="col" className="py-3.5 px-4 font-bold">
                  Type
                </th>
                <th scope="col" className="py-3.5 px-4 font-bold">
                  Related Task / Deliverable
                </th>
                <th scope="col" className="py-3.5 px-4 font-bold">
                  Uploaded By
                </th>
                <th scope="col" className="py-3.5 px-4 font-bold">
                  Date & Size
                </th>
                <th scope="col" className="py-3.5 pl-4 pr-6 text-right font-bold">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#F1F5F9] bg-white">
              {filteredFiles.map((file) => (
                <tr key={file.id} className="hover:bg-[#FAF9F6]/80 transition-colors group">
                  {/* File Name */}
                  <td className="py-4 pl-6 pr-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#FAF9F6] border border-[#E5E7EB] text-[#70A1A8] flex items-center justify-center shrink-0">
                        <FileText size={18} />
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="font-bold text-sm text-[#14334A] group-hover:text-[#70A1A8] transition-colors text-left cursor-pointer focus:outline-none truncate max-w-xs"
                      >
                        {file.name}
                      </button>
                    </div>
                  </td>

                  {/* Type */}
                  <td className="py-4 px-4 whitespace-nowrap">
                    {fileTypeBadge(file.fileType)}
                  </td>

                  {/* Related Task */}
                  <td className="py-4 px-4">
                    <span className="text-xs text-[#64748B] line-clamp-1 max-w-xs">
                      {file.relatedTask || 'General Project Asset'}
                    </span>
                  </td>

                  {/* Uploaded By */}
                  <td className="py-4 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <img
                        src={file.uploadedBy.avatar}
                        alt={file.uploadedBy.name}
                        className="w-6 h-6 rounded-full object-cover border border-[#E5E7EB]"
                      />
                      <span className="text-xs text-[#183047] font-medium">
                        {file.uploadedBy.name}
                      </span>
                    </div>
                  </td>

                  {/* Date & Size */}
                  <td className="py-4 px-4 whitespace-nowrap text-xs text-[#64748B]">
                    <div>{file.uploadDate}</div>
                    <span className="text-[10px] text-[#94A3B8]">{file.size}</span>
                  </td>

                  {/* Actions */}
                  <td className="py-4 pl-4 pr-6 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="p-1.5 text-[#64748B] hover:text-[#14334A] hover:bg-[#FAF9F6] rounded-lg transition-colors cursor-pointer"
                        title="Preview File"
                      >
                        <Eye size={15} />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDownload(file)}
                        className="p-1.5 text-[#70A1A8] hover:text-[#14334A] hover:bg-[#EBF4F5] rounded-lg transition-colors cursor-pointer"
                        title="Download File"
                      >
                        <Download size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* MOBILE CARDS VIEW */}
        <div className="sm:hidden divide-y divide-[#F1F5F9] p-2">
          {filteredFiles.map((file) => (
            <div key={file.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText size={18} className="text-[#70A1A8] shrink-0" />
                  <strong
                    onClick={() => setPreviewFile(file)}
                    className="text-xs font-bold text-[#14334A] truncate cursor-pointer"
                  >
                    {file.name}
                  </strong>
                </div>
                {fileTypeBadge(file.fileType)}
              </div>

              <div className="text-xs text-[#64748B] line-clamp-1">
                Task: {file.relatedTask || 'Project Asset'}
              </div>

              <div className="flex items-center justify-between text-xs pt-1 border-t border-[#F1F5F9]">
                <span className="text-[11px] text-[#64748B]">
                  By {file.uploadedBy.name} • {file.size}
                </span>

                <div className="flex items-center gap-1">
                  <Button
                    variant="outline-subtle"
                    size="sm"
                    onClick={() => setPreviewFile(file)}
                    className="text-xs py-1"
                  >
                    Preview
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void handleDownload(file)}
                    className="text-xs py-1"
                  >
                    Download
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Empty State */}
        {filteredFiles.length === 0 && (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB] text-[#94A3B8] flex items-center justify-center mx-auto">
              <Folder size={24} />
            </div>
            <h4 className="font-bold text-sm text-[#14334A]">No files match your filter</h4>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              Upload project artifacts, requirements PDFs, or Figma prototypes to share with team members.
            </p>
          </div>
        )}

      </div>

      <WorkspaceFileModals
        tasks={tasks}
        uploadModalOpen={uploadModalOpen}
        isUploading={isUploading}
        uploadError={uploadError}
        uploadQueue={uploadQueue}
        setUploadQueue={setUploadQueue}
        uploadRelatedTaskId={uploadRelatedTaskId}
        setUploadRelatedTaskId={setUploadRelatedTaskId}
        onCloseUpload={() => {
          if (isUploading) return;
          setUploadModalOpen(false);
          setUploadError(null);
          setUploadQueue([]);
        }}
        onFilesSelected={handleFilesSelected}
        onStartUpload={(e) => void handleStartUpload(e)}
        onRetryFailed={() => void runUploadQueue(true)}
        canRetryFailed={uploadQueue.some(
          (q) => q.status === 'error' && !validateFileForWorkspace(q.file),
        )}
        previewFile={previewFile}
        onClosePreview={() => setPreviewFile(null)}
        previewLoading={previewLoading}
        previewError={previewError}
        previewUrl={previewUrl}
        onDownload={(file) => void handleDownload(file)}
      />
    </div>
  );
}
