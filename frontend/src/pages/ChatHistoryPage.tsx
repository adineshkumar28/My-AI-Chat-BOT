import { useState } from 'react';
import { Check, MessageSquare, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { AIModeKey, Conversation } from '../types';
import { AI_MODES, AI_MODE_MAP } from '../config/modes';
import { cn, formatRelativeTime } from '../lib/utils';
import { ModeIcon } from '../components/ModeIcon';

interface ChatHistoryPageProps {
  conversations: Conversation[];
  onSelectConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onNewChat: () => void;
}

export function ChatHistoryPage({
  conversations,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  onNewChat,
}: ChatHistoryPageProps) {
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<AIModeKey | 'all'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const normalized = query.trim().toLowerCase();
  const filtered = conversations.filter((conv) => {
    if (modeFilter !== 'all' && conv.mode !== modeFilter) return false;
    if (!normalized) return true;
    return (
      conv.title.toLowerCase().includes(normalized) ||
      conv.messages.some((m) => m.content.toLowerCase().includes(normalized))
    );
  });

  const commitRename = (id: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) onRenameConversation(id, trimmed);
    setEditingId(null);
    setEditingTitle('');
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-content">Chat History</h2>
          <p className="text-sm text-content-secondary">
            Search, rename, and resume conversations stored in SQLite.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white hover:bg-accent-hover transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>New Chat</span>
        </button>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-content-muted" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by title or loaded message content..."
            className="w-full rounded-xl border border-line bg-surface pl-9 pr-4 py-2.5 text-sm text-content placeholder:text-content-muted focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/15"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setModeFilter('all')}
            className={cn(
              'rounded-full px-3 py-1 text-xs font-medium border transition-colors',
              modeFilter === 'all'
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-line bg-surface-secondary text-content-secondary hover:text-content'
            )}
          >
            All modes
          </button>
          {AI_MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setModeFilter(m.key)}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-medium border transition-colors',
                modeFilter === m.key
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-line bg-surface-secondary text-content-secondary hover:text-content'
              )}
            >
              {m.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface-secondary/40 px-6 py-12 text-center">
          <MessageSquare className="mx-auto mb-3 h-8 w-8 text-content-muted" />
          <p className="text-sm font-medium text-content">
            {conversations.length === 0 ? 'No conversations yet' : 'No matching conversations'}
          </p>
          <p className="mt-1 text-xs text-content-muted">
            {conversations.length === 0
              ? 'Start a chat from any mode to save it to your account history.'
              : 'Try adjusting your search query or mode filter.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-line rounded-2xl border border-line bg-surface overflow-hidden">
          {filtered.map((conv) => {
            const mode = AI_MODE_MAP[conv.mode] ?? AI_MODE_MAP.general;
            const isEditing = editingId === conv.id;
            return (
              <div
                key={conv.id}
                className="flex items-center gap-3 px-4 py-3.5 hover:bg-surface-secondary transition-colors"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-tertiary text-accent">
                  <ModeIcon name={mode.icon} className="w-4 h-4" />
                </div>

                {isEditing ? (
                  <form
                    className="flex min-w-0 flex-1 items-center gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename(conv.id);
                    }}
                  >
                    <input
                      autoFocus
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setEditingId(null);
                          setEditingTitle('');
                        }
                      }}
                      className="min-w-0 flex-1 rounded-lg border border-accent/60 bg-surface px-2.5 py-1.5 text-sm text-content focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-lg p-1.5 text-emerald-600 hover:bg-surface-hover"
                      aria-label="Save title"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditingTitle('');
                      }}
                      className="rounded-lg p-1.5 text-content-muted hover:bg-surface-hover"
                      aria-label="Cancel rename"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectConversation(conv.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-sm font-medium text-content">{conv.title}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-content-muted">
                        <span>{mode.label}</span>
                        <span>·</span>
                        <span className="uppercase">{conv.modelTier}</span>
                        <span>·</span>
                        <span>{conv.messageCount} messages</span>
                        <span>·</span>
                        <span>{formatRelativeTime(conv.updatedAt)}</span>
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(conv.id);
                        setEditingTitle(conv.title);
                      }}
                      className="rounded-lg p-2 text-content-muted hover:bg-surface-hover hover:text-content transition-colors"
                      aria-label={`Rename ${conv.title}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConversation(conv.id)}
                      className="rounded-lg p-2 text-content-muted hover:bg-surface-hover hover:text-red-500 transition-colors"
                      aria-label={`Delete ${conv.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
