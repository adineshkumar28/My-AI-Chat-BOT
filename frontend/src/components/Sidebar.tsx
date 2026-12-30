import { useState } from 'react';
import {
  BarChart3,
  Check,
  History,
  LogOut,
  MessageSquare,
  Moon,
  Pencil,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { ActiveView, AIModeKey, AuthUser, Conversation, UsageSummary } from '../types';
import { AI_MODES } from '../config/modes';
import { cn, formatINR } from '../lib/utils';
import { ModeIcon } from './ModeIcon';
import { useTheme } from '../context/ThemeContext';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  user: AuthUser | null;
  activeView: ActiveView;
  activeMode: AIModeKey;
  activeConversationId: string | null;
  conversations: Conversation[];
  searchQuery: string;
  usage: UsageSummary;
  onSearchChange: (q: string) => void;
  onNewChat: (mode?: AIModeKey) => void;
  onSelectMode: (mode: AIModeKey) => void;
  onSelectConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onNavigate: (view: ActiveView) => void;
  onLogout: () => void;
}

export function Sidebar({
  open,
  onClose,
  user,
  activeView,
  activeMode,
  activeConversationId,
  conversations,
  searchQuery,
  usage,
  onSearchChange,
  onNewChat,
  onSelectMode,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  onNavigate,
  onLogout,
}: SidebarProps) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const visibleConversations = conversations.slice(0, 12);

  const budgetTone =
    usage.budgetPercent >= 100
      ? 'bg-red-500'
      : usage.budgetPercent >= 90
      ? 'bg-orange-500'
      : usage.budgetPercent >= 70
      ? 'bg-amber-500'
      : 'bg-accent';

  const commitRename = (id: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) {
      onRenameConversation(id, trimmed);
    }
    setEditingId(null);
    setEditingTitle('');
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col border-r border-line bg-surface-secondary transition-transform duration-200 ease-out lg:static lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Brand header */}
        <div className="flex h-14 items-center justify-between px-4 border-b border-line-subtle shrink-0">
          <button
            type="button"
            onClick={() => onNewChat('general')}
            className="flex items-center gap-2.5 text-left focus:outline-none"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight text-content">Dinesh AI</div>
              <div className="text-[11px] text-content-muted">Multi-Model Workspace</div>
            </div>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-content-muted hover:bg-surface-hover hover:text-content lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* New Chat + Search */}
        <div className="px-3 pt-3 pb-2 space-y-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onNewChat(activeMode);
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-content text-surface hover:opacity-90 px-3 py-2 text-sm font-medium transition-opacity"
          >
            <Plus className="w-4 h-4" />
            <span>New Chat</span>
          </button>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-content-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search chats..."
              className="w-full rounded-lg border border-line bg-surface pl-8 pr-3 py-1.5 text-xs text-content placeholder:text-content-muted focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>
        </div>

        {/* Scrollable navigation */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
          {/* AI Modes */}
          <div>
            <div className="px-2 mb-1.5 text-[11px] font-medium uppercase tracking-wider text-content-muted">
              AI Modes
            </div>
            <nav className="space-y-0.5" aria-label="AI Modes">
              {AI_MODES.map((mode) => {
                const isActive =
                  activeView === 'chat' && !activeConversationId && activeMode === mode.key;
                const isActiveChatMode =
                  activeView === 'chat' && activeConversationId !== null && activeMode === mode.key;
                return (
                  <button
                    key={mode.key}
                    type="button"
                    onClick={() => {
                      onSelectMode(mode.key);
                      onClose();
                    }}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors',
                      isActive
                        ? 'bg-accent-soft text-accent font-medium'
                        : isActiveChatMode
                        ? 'bg-surface-hover text-content font-medium'
                        : 'text-content-secondary hover:bg-surface-hover hover:text-content'
                    )}
                  >
                    <ModeIcon
                      name={mode.icon}
                      className={cn(
                        'w-4 h-4 shrink-0',
                        isActive ? 'text-accent' : 'text-content-muted'
                      )}
                    />
                    <span className="truncate">{mode.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Recent Chat History */}
          <div>
            <div className="flex items-center justify-between px-2 mb-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-content-muted">
                Chat History
              </span>
              <button
                type="button"
                onClick={() => {
                  onNavigate('history');
                  onClose();
                }}
                className={cn(
                  'inline-flex items-center gap-1 text-[11px] hover:text-content transition-colors',
                  activeView === 'history' ? 'text-accent font-medium' : 'text-content-muted'
                )}
              >
                <History className="w-3 h-3" />
                <span>All</span>
              </button>
            </div>

            {visibleConversations.length === 0 ? (
              <div className="px-2.5 py-2.5 text-xs text-content-muted rounded-lg border border-dashed border-line">
                {searchQuery.trim() ? 'No matching chats.' : 'No conversations yet.'}
              </div>
            ) : (
              <div className="space-y-0.5">
                {visibleConversations.map((conv) => {
                  const selected = activeView === 'chat' && activeConversationId === conv.id;
                  const isEditing = editingId === conv.id;
                  return (
                    <div
                      key={conv.id}
                      className={cn(
                        'group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors',
                        selected
                          ? 'bg-surface-hover text-content font-medium'
                          : 'text-content-secondary hover:bg-surface-hover hover:text-content'
                      )}
                    >
                      {isEditing ? (
                        <form
                          className="flex min-w-0 flex-1 items-center gap-1"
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
                            className="min-w-0 flex-1 rounded border border-accent/50 bg-surface px-1.5 py-0.5 text-xs text-content focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded p-1 text-emerald-600 hover:bg-surface-tertiary"
                            aria-label="Save title"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditingTitle('');
                            }}
                            className="rounded p-1 text-content-muted hover:bg-surface-tertiary"
                            aria-label="Cancel rename"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectConversation(conv.id);
                              onClose();
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs"
                          >
                            <MessageSquare className="w-3.5 h-3.5 shrink-0 text-content-muted" />
                            <span className="truncate">{conv.title}</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingId(conv.id);
                              setEditingTitle(conv.title);
                            }}
                            className="opacity-0 group-hover:opacity-100 rounded p-1 text-content-muted hover:text-content transition-opacity"
                            aria-label={`Rename ${conv.title}`}
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteConversation(conv.id);
                            }}
                            className="opacity-0 group-hover:opacity-100 rounded p-1 text-content-muted hover:text-red-500 transition-opacity"
                            aria-label={`Delete ${conv.title}`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer: Budget + Settings + Theme + Account */}
        <div className="border-t border-line-subtle p-3 space-y-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onNavigate('usage');
              onClose();
            }}
            className={cn(
              'w-full rounded-lg border px-2.5 py-2 text-left transition-colors',
              activeView === 'usage'
                ? 'border-accent/40 bg-accent-soft/50'
                : 'border-line bg-surface hover:bg-surface-hover'
            )}
          >
            <div className="flex items-center justify-between text-[11px] font-medium">
              <span className="inline-flex items-center gap-1.5 text-content-secondary">
                <BarChart3 className="w-3.5 h-3.5 text-accent" />
                Monthly Budget
              </span>
              <span className="font-mono text-content">
                {formatINR(usage.monthlyCostInr)} / {formatINR(usage.monthlyBudgetInr)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-tertiary">
              <div
                className={cn('h-full rounded-full transition-all', budgetTone)}
                style={{ width: `${Math.min(100, Math.max(0, usage.budgetPercent))}%` }}
              />
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onNavigate('settings');
                onClose();
              }}
              className={cn(
                'flex flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors',
                activeView === 'settings'
                  ? 'bg-accent-soft text-accent font-medium'
                  : 'text-content-secondary hover:bg-surface-hover hover:text-content'
              )}
            >
              <Settings className="w-4 h-4" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-content-secondary hover:bg-surface-hover hover:text-content transition-colors"
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>

          {user && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-line-subtle bg-surface px-2.5 py-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-content">{user.fullName}</p>
                <p className="truncate text-[10px] text-content-muted">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="rounded-md p-1.5 text-content-muted hover:bg-surface-hover hover:text-content transition-colors"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
