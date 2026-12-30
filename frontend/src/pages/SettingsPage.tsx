import { useState, type FormEvent } from 'react';
import {
  BarChart3,
  Cpu,
  IndianRupee,
  KeyRound,
  Lock,
  Monitor,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import type { AppSettings, ModelInfo, ModelTier, ThemePreference } from '../types';
import { useTheme } from '../context/ThemeContext';
import { cn, formatINR } from '../lib/utils';
import { ApiError, changePasswordApi, getApiBaseUrl } from '../lib/api';

interface SettingsPageProps {
  settings: AppSettings;
  models: ModelInfo[];
  saveStatus?: 'idle' | 'saving' | 'saved' | 'error';
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenUsage: () => void;
}

export function SettingsPage({
  settings,
  models,
  saveStatus = 'idle',
  onUpdateSettings,
  onOpenUsage,
}: SettingsPageProps) {
  const { theme, setTheme } = useTheme();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwStatus, setPwStatus] = useState<{ kind: 'idle' | 'ok' | 'err'; msg?: string }>({
    kind: 'idle',
  });
  const [pwBusy, setPwBusy] = useState(false);

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setPwStatus({ kind: 'err', msg: 'New passwords do not match.' });
      return;
    }
    setPwBusy(true);
    setPwStatus({ kind: 'idle' });
    try {
      const res = await changePasswordApi(currentPassword, newPassword);
      setPwStatus({ kind: 'ok', msg: res.message });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPwStatus({
        kind: 'err',
        msg: err instanceof ApiError ? err.message : 'Password update failed.',
      });
    } finally {
      setPwBusy(false);
    }
  };

  const themeOptions: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-content">Settings</h2>
          <p className="text-sm text-content-secondary">
            Manage model defaults, spending guardrails, theme, and chat preferences.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {saveStatus === 'saving' && (
            <span className="text-xs text-content-muted">Saving...</span>
          )}
          {saveStatus === 'saved' && (
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Saved to server
            </span>
          )}
          {saveStatus === 'error' && (
            <span className="text-xs font-medium text-red-600 dark:text-red-400">
              Save failed
            </span>
          )}
          <button
            type="button"
            onClick={onOpenUsage}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-content hover:bg-surface-hover transition-colors"
          >
            <BarChart3 className="w-3.5 h-3.5 text-accent" />
            <span>View Usage Analytics</span>
          </button>
        </div>
      </div>

      {/* 1. Anthropic API Security & Connection */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <KeyRound className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-content">Anthropic API Configuration</h3>
            <p className="text-xs text-content-secondary mt-0.5">
              For security, API keys are never entered, transmitted, or stored in the browser. Configure{' '}
              <code className="font-mono text-[11px] rounded bg-surface-tertiary px-1 py-0.5">
                ANTHROPIC_API_KEY
              </code>{' '}
              in your backend <code className="font-mono text-[11px] rounded bg-surface-tertiary px-1 py-0.5">.env</code> file.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface-secondary px-3.5 py-2.5">
            <div className="text-[11px] text-content-muted">Backend Endpoint</div>
            <div className="mt-0.5 truncate font-mono text-xs text-content">
              {getApiBaseUrl()}
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface-secondary px-3.5 py-2.5">
            <div className="text-[11px] text-content-muted">Server Connection Status</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-content">
              <ShieldCheck
                className={cn(
                  'w-3.5 h-3.5',
                  settings.backendReachable ? 'text-emerald-500' : 'text-amber-500'
                )}
              />
              <span>
                {!settings.backendReachable
                  ? 'Backend offline (port 8000)'
                  : settings.backendApiConfigured
                  ? 'Backend online · ANTHROPIC_API_KEY configured'
                  : 'Backend online · Set ANTHROPIC_API_KEY in backend/.env'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Model Selection & Registry */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-content">Default Model Tier</h3>
            <p className="text-xs text-content-secondary mt-0.5">
              Choose the default tier for new conversations. Exact model IDs are loaded from backend environment variables.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {models.map((model) => {
            const active = settings.defaultModelTier === model.tier;
            return (
              <button
                key={model.tier}
                type="button"
                onClick={() => onUpdateSettings({ defaultModelTier: model.tier as ModelTier })}
                className={cn(
                  'rounded-xl border p-3.5 text-left transition-colors',
                  active
                    ? 'border-accent bg-accent-soft/60'
                    : 'border-line bg-surface hover:bg-surface-secondary'
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-content">{model.displayName}</span>
                  <span
                    className={cn(
                      'h-2 w-2 rounded-full',
                      active ? 'bg-accent' : 'bg-line'
                    )}
                  />
                </div>
                <p className="mt-1 text-xs text-content-secondary">{model.subtitle}</p>
                <p className="mt-2 font-mono text-[10px] text-content-muted truncate">
                  {model.configured && model.modelId
                    ? model.modelId
                    : 'Env: ANTHROPIC_' + model.tier.toUpperCase() + '_MODEL_ID'}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Monthly Spending Limit */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <IndianRupee className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-content">Monthly Spending Limit (INR)</h3>
            <p className="text-xs text-content-secondary mt-0.5">
              Triggers alerts at 70%, 90%, and 100%. Server-side enforcement activates in Phase 7.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-content-secondary mb-1.5">
              Monthly Budget (INR)
            </label>
            <input
              type="number"
              min={0}
              step={100}
              value={settings.monthlyBudgetInr}
              onChange={(e) =>
                onUpdateSettings({
                  monthlyBudgetInr: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-full rounded-lg border border-line bg-surface-secondary px-3 py-2 font-mono text-sm text-content focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/15"
            />
            <p className="mt-1.5 text-[11px] text-content-muted font-mono">
              Alerts: 70% ({formatINR(settings.monthlyBudgetInr * 0.7)}) · 90% (
              {formatINR(settings.monthlyBudgetInr * 0.9)})
            </p>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-line bg-surface-secondary px-4 py-3">
            <div className="pr-3">
              <div className="text-sm font-medium text-content">Block at 100%</div>
              <div className="text-xs text-content-muted">
                Disable further API calls when budget is reached
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.blockCallsOnBudgetReached}
              onClick={() =>
                onUpdateSettings({
                  blockCallsOnBudgetReached: !settings.blockCallsOnBudgetReached,
                })
              }
              className={cn(
                'relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors',
                settings.blockCallsOnBudgetReached ? 'bg-accent' : 'bg-line'
              )}
            >
              <span
                className={cn(
                  'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5',
                  settings.blockCallsOnBudgetReached ? 'translate-x-[22px]' : 'translate-x-0.5'
                )}
              />
            </button>
          </div>
        </div>
      </section>

      {/* 4. Theme */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-content">Appearance</h3>
          <p className="text-xs text-content-secondary mt-0.5">
            Choose light, dark, or match your system preference.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {themeOptions.map(({ value, label, icon: Icon }) => {
            const active = theme === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => setTheme(value)}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-line bg-surface hover:bg-surface-secondary text-content-secondary'
                )}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. Chat Preferences */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <SlidersHorizontal className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-content">Chat Preferences</h3>
            <p className="text-xs text-content-secondary mt-0.5">
              Defaults forwarded with every backend Messages API request.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="flex items-center justify-between text-xs font-medium text-content-secondary mb-1.5">
              <span>Max Output Tokens</span>
              <span className="font-mono text-content">{settings.maxOutputTokens}</span>
            </label>
            <input
              type="range"
              min={256}
              max={8192}
              step={256}
              value={settings.maxOutputTokens}
              onChange={(e) => onUpdateSettings({ maxOutputTokens: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <label className="flex items-center justify-between text-xs font-medium text-content-secondary mb-1.5">
              <span>Temperature</span>
              <span className="font-mono text-content">{settings.temperature.toFixed(1)}</span>
            </label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.1}
              value={settings.temperature}
              onChange={(e) => onUpdateSettings({ temperature: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-line bg-surface-secondary px-4 py-3">
          <div className="pr-3">
            <div className="text-sm font-medium text-content">Stream responses</div>
            <div className="text-xs text-content-muted">
              Display Claude output progressively via Server-Sent Events (Phase 4)
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.streamResponses}
            onClick={() => onUpdateSettings({ streamResponses: !settings.streamResponses })}
            className={cn(
              'relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors',
              settings.streamResponses ? 'bg-accent' : 'bg-line'
            )}
          >
            <span
              className={cn(
                'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5',
                settings.streamResponses ? 'translate-x-[22px]' : 'translate-x-0.5'
              )}
            />
          </button>
        </div>
      </section>

      {/* 6. Account Security (Change Password) */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-content">Account Security</h3>
            <p className="text-xs text-content-secondary mt-0.5">
              Passwords require at least 8 characters including a letter and a number (Argon2 hashed).
            </p>
          </div>
        </div>

        <form onSubmit={handlePasswordSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            className="rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs text-content"
          />
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password"
            className="rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs text-content"
          />
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm new password"
            className="rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs text-content"
          />
          <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2">
            <span
              className={cn(
                'text-xs',
                pwStatus.kind === 'ok'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : pwStatus.kind === 'err'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-content-muted'
              )}
            >
              {pwStatus.msg || ''}
            </span>
            <button
              type="submit"
              disabled={pwBusy}
              className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-60 transition-colors"
            >
              {pwBusy ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
