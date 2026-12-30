import { AlertTriangle, Menu, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { ActiveView, AIModeConfig, BudgetAlertLevel, ModelInfo, ModelTier } from '../types';
import { cn } from '../lib/utils';
import { ModeIcon } from './ModeIcon';
import { ModelSelector } from './ModelSelector';

interface HeaderProps {
  activeView: ActiveView;
  mode: AIModeConfig;
  conversationTitle?: string;
  models: ModelInfo[];
  selectedModelTier: ModelTier;
  backendReachable: boolean;
  anthropicApiConfigured: boolean;
  budgetAlertLevel: BudgetAlertLevel;
  budgetPercent: number;
  onModelChange: (tier: ModelTier) => void;
  onOpenSidebar: () => void;
  onOpenUsage: () => void;
}

export function Header({
  activeView,
  mode,
  conversationTitle,
  models,
  selectedModelTier,
  backendReachable,
  anthropicApiConfigured,
  budgetAlertLevel,
  budgetPercent,
  onModelChange,
  onOpenSidebar,
  onOpenUsage,
}: HeaderProps) {
  const heading =
    activeView === 'settings'
      ? 'Settings'
      : activeView === 'usage'
      ? 'Usage & Cost Analytics'
      : activeView === 'history'
      ? 'Chat History'
      : conversationTitle || mode.label;

  return (
    <header className="flex h-14 items-center justify-between gap-3 border-b border-line bg-surface/90 backdrop-blur-sm px-4 lg:px-6 shrink-0">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-lg p-1.5 text-content-secondary hover:bg-surface-hover hover:text-content lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {activeView === 'chat' && (
          <div className="hidden sm:flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
            <ModeIcon name={mode.icon} className="w-4 h-4" />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold text-content">{heading}</h1>
          {activeView === 'chat' && conversationTitle && (
            <p className="truncate text-[11px] text-content-muted">{mode.label}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {budgetAlertLevel !== 'ok' && (
          <button
            type="button"
            onClick={onOpenUsage}
            className={cn(
              'hidden sm:inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
              budgetAlertLevel === 'limit_100'
                ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                : budgetAlertLevel === 'warn_90'
                ? 'border-orange-300 bg-orange-50 text-orange-700 dark:border-orange-900 dark:bg-orange-950/40 dark:text-orange-300'
                : 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
            )}
          >
            <AlertTriangle className="w-3 h-3" />
            <span>{budgetPercent.toFixed(0)}% budget</span>
          </button>
        )}

        <div
          className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-secondary px-2.5 py-1 text-[11px] text-content-secondary"
          title={
            !backendReachable
              ? 'FastAPI backend is offline'
              : anthropicApiConfigured
              ? 'FastAPI backend and ANTHROPIC_API_KEY ready'
              : 'Backend online — set ANTHROPIC_API_KEY in backend/.env'
          }
        >
          {backendReachable && anthropicApiConfigured ? (
            <>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>Claude Ready</span>
            </>
          ) : backendReachable ? (
            <>
              <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
              <span>API Online · Key Missing</span>
            </>
          ) : (
            <>
              <ShieldAlert className="w-3.5 h-3.5 text-red-500" />
              <span>Backend Offline</span>
            </>
          )}
        </div>

        <ModelSelector
          models={models}
          value={selectedModelTier}
          onChange={onModelChange}
          compact
          align="right"
        />
      </div>
    </header>
  );
}
