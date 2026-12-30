export type AIModeKey =
  | 'general'
  | 'coding'
  | 'job_search'
  | 'linkedin'
  | 'learning'
  | 'image_generation'
  | 'video_generation'
  | 'video_editing'
  | 'animation';

export type ModelTier = 'haiku' | 'sonnet' | 'opus';

export type ThemePreference = 'light' | 'dark' | 'system';

export type ActiveView = 'chat' | 'history' | 'settings' | 'usage';

export type BudgetAlertLevel = 'ok' | 'warn_70' | 'warn_90' | 'limit_100';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  createdAt: string;
}

export interface SuggestedTask {
  title: string;
  description: string;
  prompt: string;
}

export interface AIModeConfig {
  key: AIModeKey;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  placeholder: string;
  icon:
    | 'Sparkles'
    | 'Code2'
    | 'Briefcase'
    | 'Linkedin'
    | 'GraduationCap'
    | 'Image'
    | 'Film'
    | 'Scissors'
    | 'Clapperboard';
  capabilities: string[];
  suggestedTasks: SuggestedTask[];
  defaultTier: ModelTier;
  externalNotice?: string;
}

export interface ModelInfo {
  tier: ModelTier;
  displayName: string;
  subtitle: string;
  bestFor: string;
  modelId: string | null;
  configured: boolean;
  isEnabled: boolean;
  inputPricePerMUsd: number | null;
  outputPricePerMUsd: number | null;
  maxOutputTokens?: number;
}

export interface AttachedFile {
  id: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  modelTier?: ModelTier | null;
  modelId?: string | null;
  inputTokens?: number;
  outputTokens?: number;
  estimatedCostUsd?: number;
  estimatedCostInr?: number;
  attachments?: AttachedFile[];
  isError?: boolean;
  errorCode?: string;
  isStreaming?: boolean;
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  mode: AIModeKey;
  modelTier: ModelTier;
  isArchived?: boolean;
  messageCount: number;
  messages: ChatMessage[];
  messagesLoaded?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DailyUsagePoint {
  date: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  costInr: number;
}

export interface UsageLogEntry {
  id: string;
  conversationId: string | null;
  messageId: string | null;
  modelTier: ModelTier;
  modelName: string;
  inputTokens: number;
  outputTokens: number;
  inputPricePerMUsd: number;
  outputPricePerMUsd: number;
  usdToInrRate: number;
  estimatedCostUsd: number;
  estimatedCostInr: number;
  status: string;
  errorCode: string | null;
  createdAt: string;
}

export interface UsageSummary {
  monthLabel: string;
  dailyTokens: number;
  dailyCostInr: number;
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  monthlyCostInr: number;
  monthlyCostUsd: number;
  allTimeRequests: number;
  allTimeTokens: number;
  allTimeCostUsd: number;
  allTimeCostInr: number;
  monthlyBudgetInr: number;
  usdToInrRate: number;
  budgetPercent: number;
  alertLevel: BudgetAlertLevel;
  callsBlocked: boolean;
  blockOnBudgetReached: boolean;
  modelBreakdown: Array<{
    tier: ModelTier;
    modelName?: string | null;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    costInr: number;
    requests: number;
  }>;
}

export interface AppSettings {
  defaultModelTier: ModelTier;
  theme: ThemePreference;
  monthlyBudgetInr: number;
  blockCallsOnBudgetReached: boolean;
  maxOutputTokens: number;
  temperature: number;
  streamResponses: boolean;
  usdToInrRate: number;
  warnThreshold1: number;
  warnThreshold2: number;
  hardLimitThreshold: number;
  backendApiConfigured: boolean;
  backendReachable: boolean;
}

export type JobStatus = 'saved' | 'applied' | 'interview' | 'offer' | 'rejected' | 'withdrawn';
export type LearningDifficulty = 'beginner' | 'intermediate' | 'advanced';
export type LearningStatus = 'not_started' | 'in_progress' | 'completed';

export interface JobApplication {
  id: string;
  company: string;
  role: string;
  location: string | null;
  jobUrl: string | null;
  salaryRange: string | null;
  status: JobStatus;
  matchScore: number | null;
  notes: string | null;
  appliedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LearningProgressItem {
  id: string;
  topic: string;
  category: string;
  difficulty: LearningDifficulty;
  status: LearningStatus;
  progressPercent: number;
  quizScore: number | null;
  notes: string | null;
  lastStudiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
