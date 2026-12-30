import type { ModelInfo, ModelTier } from '../types';

/**
 * Default client-side tier metadata.
 * Exact Anthropic model IDs and token prices are loaded strictly from backend
 * environment configuration in Phase 3/4. No model IDs are invented here.
 */
export const DEFAULT_MODEL_REGISTRY: ModelInfo[] = [
  {
    tier: 'haiku',
    displayName: 'Claude Haiku',
    subtitle: 'Fast & economical',
    bestFor: 'Quick Q&A, drafting, formatting, prompt helpers',
    modelId: null,
    configured: false,
    isEnabled: false,
    inputPricePerMUsd: null,
    outputPricePerMUsd: null,
  },
  {
    tier: 'sonnet',
    displayName: 'Claude Sonnet',
    subtitle: 'Balanced default',
    bestFor: 'Coding, analysis, learning plans, daily workflows',
    modelId: null,
    configured: false,
    isEnabled: false,
    inputPricePerMUsd: null,
    outputPricePerMUsd: null,
  },
  {
    tier: 'opus',
    displayName: 'Claude Opus',
    subtitle: 'Deep reasoning',
    bestFor: 'Complex architecture, deep debugging, thorough synthesis',
    modelId: null,
    configured: false,
    isEnabled: false,
    inputPricePerMUsd: null,
    outputPricePerMUsd: null,
  },
];

export const MODEL_TIER_MAP: Record<ModelTier, ModelInfo> =
  DEFAULT_MODEL_REGISTRY.reduce(
    (acc, model) => {
      acc[model.tier] = model;
      return acc;
    },
    {} as Record<ModelTier, ModelInfo>
  );
