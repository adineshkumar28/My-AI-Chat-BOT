import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Cpu, Zap, BrainCircuit } from 'lucide-react';
import type { ModelInfo, ModelTier } from '../types';
import { cn } from '../lib/utils';

interface ModelSelectorProps {
  models: ModelInfo[];
  value: ModelTier;
  onChange: (tier: ModelTier) => void;
  compact?: boolean;
  align?: 'left' | 'right';
}

function TierIcon({ tier, className = 'w-3.5 h-3.5' }: { tier: ModelTier; className?: string }) {
  if (tier === 'haiku') return <Zap className={className} />;
  if (tier === 'opus') return <BrainCircuit className={className} />;
  return <Cpu className={className} />;
}

export function ModelSelector({
  models,
  value,
  onChange,
  compact = false,
  align = 'left',
}: ModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const selected = models.find((m) => m.tier === value) ?? models[1] ?? models[0];

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inline-flex items-center gap-2 rounded-lg border border-line bg-surface hover:bg-surface-hover transition-colors text-content focus:outline-none focus:ring-2 focus:ring-accent/30',
          compact ? 'px-2.5 py-1.5 text-xs font-medium' : 'px-3 py-1.5 text-sm font-medium'
        )}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <TierIcon tier={selected.tier} className="w-3.5 h-3.5 text-accent" />
        <span>{selected.displayName}</span>
        <ChevronDown
          className={cn(
            'w-3.5 h-3.5 text-content-muted transition-transform',
            open && 'rotate-180'
          )}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={cn(
            'absolute z-50 mt-2 w-72 rounded-xl border border-line bg-surface shadow-lg p-1.5',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-content-muted">
            Select Model Tier
          </div>
          {models.map((model) => {
            const active = model.tier === value;
            return (
              <button
                key={model.tier}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(model.tier);
                  setOpen(false);
                }}
                className={cn(
                  'w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors',
                  active ? 'bg-accent-soft/70 text-content' : 'hover:bg-surface-hover text-content'
                )}
              >
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-tertiary text-accent">
                  <TierIcon tier={model.tier} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{model.displayName}</span>
                    {active && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                  </div>
                  <p className="text-xs text-content-secondary">{model.subtitle}</p>
                  <p className="text-[11px] text-content-muted mt-0.5 leading-snug">
                    {model.bestFor}
                  </p>
                  <p className="text-[10px] font-mono text-content-muted mt-1 truncate">
                    {model.configured && model.modelId
                      ? model.modelId
                      : 'Model ID: configure in backend .env'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
