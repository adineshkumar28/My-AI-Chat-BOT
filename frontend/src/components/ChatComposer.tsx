import { useEffect, useRef, useState, type KeyboardEvent, type ChangeEvent } from 'react';
import { ArrowUp, FileText, Loader2, Paperclip, Square, X } from 'lucide-react';
import type { AIModeConfig, AttachedFile, ModelInfo, ModelTier } from '../types';
import { ApiError, deleteFileApi, uploadFileApi } from '../lib/api';
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  cn,
  formatFileSize,
  validateAttachment,
} from '../lib/utils';
import { ModelSelector } from './ModelSelector';
import { ModeIcon } from './ModeIcon';

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (attachments: AttachedFile[]) => void;
  onStop?: () => void;
  isGenerating?: boolean;
  conversationId?: string | null;
  mode: AIModeConfig;
  models: ModelInfo[];
  selectedModelTier: ModelTier;
  onModelChange: (tier: ModelTier) => void;
  large?: boolean;
  disabled?: boolean;
}

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  isGenerating = false,
  conversationId = null,
  mode,
  models,
  selectedModelTier,
  onModelChange,
  large = false,
  disabled = false,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachments, setAttachments] = useState<AttachedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = large ? 220 : 180;
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  }, [value, large]);

  const canSend =
    (value.trim().length > 0 || attachments.length > 0) &&
    !uploading &&
    (!disabled || isGenerating);

  const triggerSubmit = () => {
    if (!canSend || isGenerating) return;
    const filesToSend = [...attachments];
    setAttachments([]);
    setUploadError(null);
    onSubmit(filesToSend);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      triggerSubmit();
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length === 0) return;

    setUploadError(null);
    setUploading(true);
    const remainingSlots = Math.max(0, 5 - attachments.length);
    const toUpload = files.slice(0, remainingSlots);
    const uploaded: AttachedFile[] = [];

    for (const file of toUpload) {
      const localErr = validateAttachment(file);
      if (localErr) {
        setUploadError(localErr);
        continue;
      }
      try {
        const dto = await uploadFileApi(file, conversationId);
        uploaded.push({
          id: dto.id,
          name: dto.name,
          sizeBytes: dto.sizeBytes,
          mimeType: dto.mimeType,
        });
      } catch (err) {
        setUploadError(
          err instanceof ApiError ? err.message : `Failed to upload ${file.name}.`
        );
      }
    }

    if (uploaded.length > 0) {
      setAttachments((prev) => [...prev, ...uploaded].slice(0, 5));
    }
    setUploading(false);
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
    void deleteFileApi(id).catch(() => {});
  };

  return (
    <div className="w-full">
      <div
        className={cn(
          'rounded-2xl border border-line bg-surface shadow-composer transition-colors focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent/15',
          large ? 'p-3.5 sm:p-4' : 'p-2.5 sm:p-3'
        )}
      >
        {/* Attachment chips */}
        {(attachments.length > 0 || uploading) && (
          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            {attachments.map((file) => (
              <div
                key={file.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-secondary px-2.5 py-1 text-xs text-content"
              >
                <FileText className="w-3.5 h-3.5 text-accent shrink-0" />
                <span className="max-w-[160px] truncate">{file.name}</span>
                <span className="text-[10px] text-content-muted">
                  {formatFileSize(file.sizeBytes)}
                </span>
                <button
                  type="button"
                  onClick={() => removeAttachment(file.id)}
                  className="ml-0.5 rounded p-0.5 text-content-muted hover:text-content"
                  aria-label={`Remove ${file.name}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
            {uploading && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-line px-2.5 py-1 text-xs text-content-muted">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                Uploading &amp; extracting...
              </span>
            )}
          </div>
        )}

        {uploadError && (
          <div className="mb-2 rounded-lg border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/30 px-2.5 py-1.5 text-xs text-red-700 dark:text-red-300">
            {uploadError}
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={large ? 3 : 1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={mode.placeholder}
          disabled={disabled}
          className={cn(
            'w-full resize-none bg-transparent text-content placeholder:text-content-muted focus:outline-none leading-relaxed',
            large ? 'text-[15px] min-h-[76px]' : 'text-[15px] min-h-[28px]'
          )}
        />

        {/* Bottom toolbar */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line-subtle">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ALLOWED_UPLOAD_EXTENSIONS.join(',')}
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading || attachments.length >= 5}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-content-secondary hover:bg-surface-hover hover:text-content disabled:opacity-50 transition-colors"
              title="Attach text, code, or PDF files (max 10 MB, up to 5 files)"
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Attach</span>
            </button>

            <span className="inline-flex items-center gap-1 rounded-md bg-surface-tertiary px-2 py-1 text-[11px] font-medium text-content-secondary">
              <ModeIcon name={mode.icon} className="w-3 h-3 text-accent" />
              <span>{mode.shortLabel}</span>
            </span>

            <div className="hidden sm:block">
              <ModelSelector
                models={models}
                value={selectedModelTier}
                onChange={onModelChange}
                compact
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden md:inline text-[11px] text-content-muted">
              Enter to send · Shift+Enter newline
            </span>

            {isGenerating ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-content px-3 text-xs font-medium text-surface hover:opacity-90 transition-opacity"
                aria-label="Stop generation"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={triggerSubmit}
                disabled={!canSend}
                className={cn(
                  'inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors',
                  canSend
                    ? 'bg-accent text-white hover:bg-accent-hover'
                    : 'bg-surface-tertiary text-content-muted cursor-not-allowed'
                )}
                aria-label="Send message"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="mt-2 text-center text-[11px] text-content-muted">
        All Anthropic Claude API calls and document parsing run strictly on the backend. Never upload secrets.
      </p>
    </div>
  );
}
