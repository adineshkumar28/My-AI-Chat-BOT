import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  IndianRupee,
  Info,
  Layers,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type {
  DailyUsagePoint,
  ModelInfo,
  ModelTier,
  UsageLogEntry,
  UsageSummary,
} from '../types';
import {
  ApiError,
  downloadUsageCsv,
  fetchDailyUsage,
  fetchUsageLogs,
  fetchUsageSummary,
} from '../lib/api';
import { cn, formatINR, formatTokens, formatUSD } from '../lib/utils';

interface UsagePageProps {
  usage: UsageSummary;
  models: ModelInfo[];
  blockOnBudgetReached: boolean;
  onOpenSettings: () => void;
}

export function UsagePage({
  usage: initialUsage,
  models,
  blockOnBudgetReached,
  onOpenSettings,
}: UsagePageProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => initialUsage.monthLabel || new Date().toISOString().slice(0, 7)
  );
  const [summary, setSummary] = useState<UsageSummary>(initialUsage);
  const [dailySeries, setDailySeries] = useState<DailyUsagePoint[]>([]);
  const [logs, setLogs] = useState<UsageLogEntry[]>([]);
  const [tierFilter, setTierFilter] = useState<ModelTier | 'all'>('all');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async (month: string, tier: ModelTier | 'all') => {
    setLoading(true);
    setError(null);
    try {
      const [sum, series, logRows] = await Promise.all([
        fetchUsageSummary(month),
        fetchDailyUsage(month),
        fetchUsageLogs(tier === 'all' ? undefined : tier),
      ]);
      setSummary(sum);
      setDailySeries(series);
      setLogs(logRows);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load usage analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll(selectedMonth, tierFilter);
  }, [selectedMonth, tierFilter, loadAll]);

  const handleExport = async () => {
    setExporting(true);
    setError(null);
    try {
      await downloadUsageCsv(selectedMonth);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to export CSV report.');
    } finally {
      setExporting(false);
    }
  };

  const totalMonthlyTokens = summary.monthlyInputTokens + summary.monthlyOutputTokens;
  const pct = Math.min(100, Math.max(0, summary.budgetPercent));
  const maxDailyTokens = Math.max(
    1,
    ...dailySeries.map((d) => d.inputTokens + d.outputTokens)
  );

  const alertLevel =
    summary.budgetPercent >= 100
      ? 'critical'
      : summary.budgetPercent >= 90
      ? 'high'
      : summary.budgetPercent >= 70
      ? 'warn'
      : 'ok';

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      {/* Header + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-content">
            Usage & Cost Management
          </h2>
          <p className="text-sm text-content-secondary">
            Real Anthropic API input/output tokens, separate pricing rates, INR estimates, and budget guards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-mono text-content"
            aria-label="Select usage month"
          />
          <button
            type="button"
            onClick={() => void loadAll(selectedMonth, tierFilter)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-content hover:bg-surface-hover disabled:opacity-60"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-content hover:bg-surface-hover disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5 text-accent" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover transition-colors"
          >
            Configure Budget
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Budget threshold alert banner */}
      {alertLevel !== 'ok' && (
        <div
          className={cn(
            'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
            alertLevel === 'critical'
              ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300'
              : alertLevel === 'high'
              ? 'border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-900 dark:bg-orange-950/30 dark:text-orange-300'
              : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300'
          )}
        >
          <AlertTriangle className="mt-0.5 w-4 h-4 shrink-0" />
          <span>
            {alertLevel === 'critical'
              ? `Monthly budget reached (${summary.budgetPercent.toFixed(1)}%). ${
                  blockOnBudgetReached
                    ? 'Further API calls are blocked server-side.'
                    : 'Hard block is currently disabled.'
                }`
              : `Warning: You have used ${summary.budgetPercent.toFixed(
                  1
                )}% of your configured monthly budget.`}
          </span>
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-content-muted">
            <span>Monthly Cost</span>
            <IndianRupee className="w-4 h-4 text-accent" />
          </div>
          <p className="mt-2 text-xl font-semibold font-mono text-content">
            {formatINR(summary.monthlyCostInr)}
          </p>
          <p className="mt-1 text-[11px] text-content-muted font-mono">
            {formatUSD(summary.monthlyCostUsd)} · ₹{summary.usdToInrRate.toFixed(2)}/$
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-content-muted">
            <span>Today</span>
            <Activity className="w-4 h-4 text-accent" />
          </div>
          <p className="mt-2 text-xl font-semibold font-mono text-content">
            {formatTokens(summary.dailyTokens)}
          </p>
          <p className="mt-1 text-[11px] text-content-muted font-mono">
            {formatINR(summary.dailyCostInr)} today
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-content-muted">
            <span>Input Tokens</span>
            <ArrowUpRight className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-xl font-semibold font-mono text-content">
            {formatTokens(summary.monthlyInputTokens)}
          </p>
          <p className="mt-1 text-[11px] text-content-muted">Priced independently</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-content-muted">
            <span>Output Tokens</span>
            <ArrowDownLeft className="w-4 h-4 text-accent" />
          </div>
          <p className="mt-2 text-xl font-semibold font-mono text-content">
            {formatTokens(summary.monthlyOutputTokens)}
          </p>
          <p className="mt-1 text-[11px] text-content-muted">
            Month: {formatTokens(totalMonthlyTokens)}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-content-muted">
            <span>All-Time Total</span>
            <Layers className="w-4 h-4 text-accent" />
          </div>
          <p className="mt-2 text-xl font-semibold font-mono text-content">
            {formatINR(summary.allTimeCostInr)}
          </p>
          <p className="mt-1 text-[11px] text-content-muted font-mono">
            {summary.allTimeRequests} req · {formatTokens(summary.allTimeTokens)}
          </p>
        </div>
      </div>

      {/* Budget Progress Bar */}
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-content">
              Monthly Budget Utilization ({selectedMonth})
            </h3>
            <p className="text-xs text-content-muted">
              Warnings trigger at 70%, 90%, and 100%.{' '}
              {blockOnBudgetReached
                ? 'API calls pause automatically at 100%.'
                : 'Auto-block at 100% is turned off.'}
            </p>
          </div>
          <div className="text-right font-mono">
            <span className="text-sm font-semibold text-content">
              {formatINR(summary.monthlyCostInr)}
            </span>
            <span className="text-xs text-content-muted">
              {' '}
              / {formatINR(summary.monthlyBudgetInr)} ({summary.budgetPercent.toFixed(1)}%)
            </span>
          </div>
        </div>

        <div className="relative h-3 w-full overflow-hidden rounded-full bg-surface-tertiary">
          <div
            className={cn(
              'h-full rounded-full transition-all',
              alertLevel === 'critical'
                ? 'bg-red-500'
                : alertLevel === 'high'
                ? 'bg-orange-500'
                : alertLevel === 'warn'
                ? 'bg-amber-500'
                : 'bg-accent'
            )}
            style={{ width: `${pct}%` }}
          />
          <span
            className="absolute top-0 bottom-0 w-px bg-content/30"
            style={{ left: '70%' }}
            title="70% Warning Threshold"
          />
          <span
            className="absolute top-0 bottom-0 w-px bg-content/45"
            style={{ left: '90%' }}
            title="90% Critical Warning Threshold"
          />
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono text-content-muted">
          <span>0%</span>
          <span>70% Warn</span>
          <span>90% Critical</span>
          <span>100% Limit</span>
        </div>
      </div>

      {/* Daily Usage Bar Chart */}
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-content">Daily Token Activity</h3>
            <p className="text-xs text-content-muted">
              Input (emerald) vs output (indigo) tokens per day for {selectedMonth}.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-content-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              Input
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-accent" />
              Output
            </span>
          </div>
        </div>

        <div className="flex h-36 items-end gap-1 overflow-x-auto pb-1">
          {dailySeries.map((day) => {
            const total = day.inputTokens + day.outputTokens;
            const inPct = total > 0 ? (day.inputTokens / maxDailyTokens) * 100 : 0;
            const outPct = total > 0 ? (day.outputTokens / maxDailyTokens) * 100 : 0;
            const dayNum = day.date.slice(8, 10);
            return (
              <div
                key={day.date}
                className="group flex flex-1 min-w-[14px] flex-col items-center gap-1"
                title={`${day.date}: In ${day.inputTokens}, Out ${day.outputTokens}, ${formatINR(day.costInr)} (${day.requests} req)`}
              >
                <div className="flex h-28 w-full flex-col justify-end overflow-hidden rounded-t bg-surface-tertiary/60">
                  {outPct > 0 && (
                    <div
                      className="w-full bg-accent transition-all"
                      style={{ height: `${Math.max(2, outPct)}%` }}
                    />
                  )}
                  {inPct > 0 && (
                    <div
                      className="w-full bg-emerald-500 transition-all"
                      style={{ height: `${Math.max(2, inPct)}%` }}
                    />
                  )}
                </div>
                <span className="text-[9px] font-mono text-content-muted">{dayNum}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Model-wise breakdown */}
      <div className="rounded-2xl border border-line bg-surface overflow-hidden">
        <div className="border-b border-line px-5 py-3.5">
          <h3 className="text-sm font-semibold text-content">Model-Wise Breakdown</h3>
          <p className="text-xs text-content-muted">
            Separate input and output pricing configured via backend environment variables.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-surface-secondary text-[11px] uppercase tracking-wider text-content-muted">
              <tr>
                <th className="px-5 py-3 font-medium">Model Tier</th>
                <th className="px-5 py-3 font-medium">Requests</th>
                <th className="px-5 py-3 font-medium">Input Tokens</th>
                <th className="px-5 py-3 font-medium">Output Tokens</th>
                <th className="px-5 py-3 font-medium">Rates (USD / 1M)</th>
                <th className="px-5 py-3 font-medium text-right">Est. Cost (INR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {models.map((model) => {
                const row = summary.modelBreakdown.find((b) => b.tier === model.tier);
                return (
                  <tr key={model.tier} className="hover:bg-surface-secondary/60">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-content">{model.displayName}</div>
                      <div className="font-mono text-[11px] text-content-muted">
                        {model.modelId || row?.modelName || 'Not configured in backend .env'}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-content-secondary">
                      {row?.requests ?? 0}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-content-secondary">
                      {formatTokens(row?.inputTokens ?? 0)}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-content-secondary">
                      {formatTokens(row?.outputTokens ?? 0)}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-content-muted">
                      {model.inputPricePerMUsd !== null && model.outputPricePerMUsd !== null
                        ? `In $${model.inputPricePerMUsd} / Out $${model.outputPricePerMUsd}`
                        : 'Configure in backend .env'}
                    </td>
                    <td className="px-5 py-3.5 font-mono font-medium text-right text-content">
                      {formatINR(row?.costInr ?? 0)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Request Ledger */}
      <div className="rounded-2xl border border-line bg-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-content">Recent API Request Ledger</h3>
            <p className="text-xs text-content-muted">
              Immutable snapshot of token counts, FX rate, and pricing at request time.
            </p>
          </div>
          <div className="flex gap-1">
            {(['all', 'haiku', 'sonnet', 'opus'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setTierFilter(tier)}
                className={cn(
                  'rounded-full border px-2.5 py-0.5 text-[11px] capitalize',
                  tierFilter === tier
                    ? 'border-accent bg-accent-soft text-accent font-medium'
                    : 'border-line text-content-muted hover:text-content'
                )}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        {logs.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-content-muted">
            No API request logs recorded yet for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-surface-secondary text-[11px] uppercase tracking-wider text-content-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Timestamp</th>
                  <th className="px-4 py-2.5 font-medium">Model</th>
                  <th className="px-4 py-2.5 font-medium">In / Out Tokens</th>
                  <th className="px-4 py-2.5 font-medium">Snapshot (USD/1M)</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium text-right">Est. INR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-secondary/50">
                    <td className="px-4 py-2.5 font-mono text-content-muted whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('en-IN', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-medium uppercase text-content">{log.modelTier}</span>
                      <span className="ml-1.5 font-mono text-[10px] text-content-muted">
                        {log.modelName}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-content-secondary">
                      {log.inputTokens} / {log.outputTokens}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-content-muted">
                      ${log.inputPricePerMUsd} / ${log.outputPricePerMUsd}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[10px] font-medium',
                          log.status === 'success'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                        )}
                      >
                        {log.status === 'success' ? 'success' : log.errorCode || log.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono font-medium text-right text-content">
                      {formatINR(log.estimatedCostInr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Transparency note */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-line bg-surface-secondary px-4 py-3 text-xs text-content-secondary">
        <span className="inline-flex items-start gap-2">
          <Info className="mt-0.5 w-4 h-4 shrink-0 text-accent" />
          <span>
            Token totals come directly from Anthropic API{' '}
            <code className="font-mono text-[11px] rounded bg-surface-tertiary px-1 py-0.5">
              usage
            </code>{' '}
            payloads saved in SQLite. Pricing and FX rate are configurable in backend env vars.
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-content-muted shrink-0">
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Auto-reload is never controlled by this app</span>
        </span>
      </div>
    </div>
  );
}
