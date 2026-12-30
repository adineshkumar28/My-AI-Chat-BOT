import { ArrowRight, Clock, Info, MessageSquare, Sparkles } from 'lucide-react';
import type {
  AIModeConfig,
  AttachedFile,
  Conversation,
  ModelInfo,
  ModelTier,
} from '../types';
import { AI_MODE_MAP } from '../config/modes';
import { formatRelativeTime } from '../lib/utils';
import { ChatComposer } from './ChatComposer';
import { ModeIcon } from './ModeIcon';
import { ModeToolsPanel } from './ModeToolsPanel';

interface DashboardHomeProps {
  mode: AIModeConfig;
  draft: string;
  onDraftChange: (value: string) => void;
  onSubmit: (attachments: AttachedFile[]) => void;
  onSelectPrompt: (prompt: string) => void;
  models: ModelInfo[];
  selectedModelTier: ModelTier;
  onModelChange: (tier: ModelTier) => void;
  recentConversations: Conversation[];
  onSelectConversation: (id: string) => void;
  onViewAllHistory: () => void;
}

export function DashboardHome({
  mode,
  draft,
  onDraftChange,
  onSubmit,
  onSelectPrompt,
  models,
  selectedModelTier,
  onModelChange,
  recentConversations,
  onSelectConversation,
  onViewAllHistory,
}: DashboardHomeProps) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-8 sm:px-6 lg:py-12">
      {/* Welcome & Intro */}
      <div className="mb-7 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-accent/20 bg-accent-soft text-accent">
          {mode.key === 'general' ? (
            <Sparkles className="w-6 h-6" />
          ) : (
            <ModeIcon name={mode.icon} className="w-6 h-6" />
          )}
        </div>
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-content">
          {mode.key === 'general' ? 'Welcome to Dinesh AI' : mode.label}
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm sm:text-[15px] text-content-secondary leading-relaxed">
          {mode.description}
        </p>

        {/* Capability pills */}
        <div className="mt-4 flex flex-wrap justify-center gap-1.5">
          {mode.capabilities.map((cap) => (
            <span
              key={cap}
              className="rounded-full border border-line bg-surface-secondary px-2.5 py-0.5 text-xs text-content-secondary"
            >
              {cap}
            </span>
          ))}
        </div>
      </div>

      {/* External provider transparency notice */}
      {mode.externalNotice && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-line bg-surface-secondary px-4 py-3 text-xs text-content-secondary">
          <Info className="mt-0.5 w-4 h-4 shrink-0 text-accent" />
          <span>{mode.externalNotice}</span>
        </div>
      )}

      {/* Large Chat Input */}
      <div className="mb-6">
        <ChatComposer
          value={draft}
          onChange={onDraftChange}
          onSubmit={onSubmit}
          mode={mode}
          models={models}
          selectedModelTier={selectedModelTier}
          onModelChange={onModelChange}
          large
        />
      </div>

      {/* Mode Workbench: real Job/Learning trackers + structured prompt builders */}
      <section className="mb-7">
        <ModeToolsPanel
          mode={mode.key}
          onInsertPrompt={(prompt) => onSelectPrompt(prompt)}
        />
      </section>

      {/* Suggested Task Cards */}
      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-medium uppercase tracking-wider text-content-muted">
            Suggested Tasks · {mode.shortLabel}
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {mode.suggestedTasks.map((task) => (
            <button
              key={task.title}
              type="button"
              onClick={() => onSelectPrompt(task.prompt)}
              className="group flex flex-col justify-between rounded-xl border border-line bg-surface p-4 text-left hover:border-accent/40 hover:bg-surface-secondary transition-colors"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-content">{task.title}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-content-muted opacity-0 transition-opacity group-hover:opacity-100 shrink-0" />
                </div>
                <p className="mt-1 text-xs leading-relaxed text-content-secondary">
                  {task.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Conversations */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-medium uppercase tracking-wider text-content-muted">
            Recent Conversations
          </h3>
          {recentConversations.length > 0 && (
            <button
              type="button"
              onClick={onViewAllHistory}
              className="text-xs font-medium text-accent hover:text-accent-hover transition-colors"
            >
              View all
            </button>
          )}
        </div>

        {recentConversations.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-line bg-surface-secondary/50 px-4 py-4 text-sm text-content-muted">
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span>
              Your conversations will appear here. Backend persistence with SQLite connects in Phase 3–5.
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {recentConversations.slice(0, 4).map((conv) => {
              const convMode = AI_MODE_MAP[conv.mode];
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectConversation(conv.id)}
                  className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 text-left hover:bg-surface-secondary transition-colors"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-tertiary text-accent">
                    <ModeIcon name={convMode.icon} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-content">{conv.title}</p>
                    <p className="flex items-center gap-1.5 text-[11px] text-content-muted">
                      <span>{convMode.shortLabel}</span>
                      <span>·</span>
                      <Clock className="w-3 h-3" />
                      <span>{formatRelativeTime(conv.updatedAt)}</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
