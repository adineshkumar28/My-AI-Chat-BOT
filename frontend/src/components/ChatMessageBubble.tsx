import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Coins,
  Copy,
  FileText,
  RefreshCw,
  Sparkles,
  User,
} from 'lucide-react';
import type { ChatMessage } from '../types';
import { cn, formatFileSize, formatINR, formatTokens } from '../lib/utils';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatMessageBubbleProps {
  message: ChatMessage;
  onRegenerate?: () => void;
  isLatestAssistant?: boolean;
  disableRegenerate?: boolean;
}

export function ChatMessageBubble({
  message,
  onRegenerate,
  isLatestAssistant = false,
  disableRegenerate = false,
}: ChatMessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (isUser) {
    return (
      <div className="flex justify-end gap-3">
        <div className="max-w-[85%] sm:max-w-[75%] space-y-1.5">
          {message.attachments && message.attachments.length > 0 && (
            <div className="flex flex-wrap justify-end gap-1.5">
              {message.attachments.map((file) => (
                <div
                  key={file.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-secondary px-2.5 py-1 text-xs text-content-secondary"
                >
                  <FileText className="w-3.5 h-3.5 text-accent" />
                  <span className="max-w-[160px] truncate">{file.name}</span>
                  <span className="text-[10px] text-content-muted">
                    {formatFileSize(file.sizeBytes)}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="rounded-2xl rounded-tr-md bg-surface-tertiary px-4 py-3 text-[15px] leading-relaxed text-content whitespace-pre-wrap">
            {message.content}
          </div>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface-secondary text-content-secondary">
          <User className="w-4 h-4" />
        </div>
      </div>
    );
  }

  const errorBadgeLabel =
    message.errorCode === 'budget_exceeded'
      ? 'Budget Limit Reached'
      : message.errorCode === 'provider_not_configured'
      ? 'Configuration Required'
      : message.isError
      ? 'Request Error'
      : null;

  return (
    <div className="flex gap-3">
      <div
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
          message.isError
            ? 'border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-400'
            : 'border-accent/25 bg-accent-soft text-accent'
        )}
      >
        {message.isError ? (
          <AlertCircle className="w-4 h-4" />
        ) : (
          <Sparkles className="w-4 h-4" />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-content">Dinesh AI</span>
          {message.modelTier && (
            <span className="rounded bg-surface-tertiary px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-content-muted">
              {message.modelTier}
            </span>
          )}
          {message.modelId && !message.isError && (
            <span className="hidden sm:inline font-mono text-[10px] text-content-muted">
              {message.modelId}
            </span>
          )}
          {errorBadgeLabel && (
            <span className="rounded bg-amber-100 dark:bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
              {errorBadgeLabel}
            </span>
          )}
        </div>

        <div
          className={cn(
            message.isError &&
              'rounded-xl border border-amber-200 bg-amber-50/60 dark:border-amber-900/50 dark:bg-amber-950/20 px-4 py-3'
          )}
        >
          {message.content ? (
            <MarkdownRenderer content={message.content} />
          ) : message.isStreaming ? (
            <div className="flex items-center gap-2 py-1 text-sm text-content-muted">
              <span className="inline-block h-2 w-2 rounded-full bg-accent animate-pulse" />
              <span>Thinking...</span>
            </div>
          ) : null}
          {message.isStreaming && message.content && (
            <span className="ml-0.5 inline-block h-4 w-1.5 align-middle bg-accent/80 animate-pulse" />
          )}
        </div>

        {/* Actions & Real Token Usage */}
        {!message.isStreaming && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-content-muted hover:bg-surface-hover hover:text-content transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>

            {isLatestAssistant && onRegenerate && (
              <button
                type="button"
                disabled={disableRegenerate}
                onClick={onRegenerate}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-content-muted hover:bg-surface-hover hover:text-content disabled:opacity-50 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Regenerate</span>
              </button>
            )}

            {!message.isError &&
              ((message.inputTokens ?? 0) > 0 || (message.outputTokens ?? 0) > 0) && (
                <div className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-line-subtle bg-surface-secondary px-2 py-0.5 font-mono text-[11px] text-content-muted">
                  <Coins className="w-3 h-3 text-accent" />
                  <span>
                    In {formatTokens(message.inputTokens ?? 0)} · Out{' '}
                    {formatTokens(message.outputTokens ?? 0)}
                  </span>
                  {message.estimatedCostInr !== undefined && (
                    <span>· {formatINR(message.estimatedCostInr)}</span>
                  )}
                </div>
              )}
          </div>
        )}
      </div>
    </div>
  );
}
