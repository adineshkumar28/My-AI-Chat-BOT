import type {
  AIModeKey,
  AppSettings,
  AuthUser,
  BudgetAlertLevel,
  ChatMessage,
  Conversation,
  DailyUsagePoint,
  JobApplication,
  JobStatus,
  LearningDifficulty,
  LearningProgressItem,
  LearningStatus,
  ModelInfo,
  ModelTier,
  ThemePreference,
  UsageLogEntry,
  UsageSummary,
} from '../types';
import { MODEL_TIER_MAP } from '../config/models';

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1'
).replace(/\/+$/, '');

const TOKEN_STORAGE_KEY = 'dinesh_ai_jwt';

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'api_error') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface HealthStatus {
  reachable: boolean;
  anthropicApiConfigured: boolean;
  database?: string;
}

// --- DTO mappers ---

interface RawUser {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  created_at: string;
}

interface RawMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  model_tier: string | null;
  model_id: string | null;
  input_tokens: number;
  output_tokens: number;
  estimated_cost_usd: number;
  estimated_cost_inr: number;
  created_at: string;
}

interface RawConversation {
  id: string;
  title: string;
  mode: string;
  model_tier: string;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  message_count: number;
  messages?: RawMessage[];
}

interface RawModel {
  tier: ModelTier;
  model_id: string | null;
  display_name: string;
  description: string;
  input_price_per_m_usd: number;
  output_price_per_m_usd: number;
  max_output_tokens: number;
  is_enabled: boolean;
  configured: boolean;
}

interface RawSettings {
  default_model_tier: ModelTier;
  theme: ThemePreference;
  monthly_budget_inr: number;
  block_on_budget_reached: boolean;
  max_output_tokens: number;
  temperature: number;
  stream_responses: boolean;
  anthropic_api_configured: boolean;
  usd_to_inr_rate: number;
  warn_threshold_1: number;
  warn_threshold_2: number;
  hard_limit_threshold: number;
}

interface RawUsageSummary {
  month_label: string;
  daily_tokens: number;
  daily_cost_inr: number;
  monthly_input_tokens: number;
  monthly_output_tokens: number;
  monthly_cost_usd: number;
  monthly_cost_inr: number;
  all_time_requests: number;
  all_time_tokens: number;
  all_time_cost_usd: number;
  all_time_cost_inr: number;
  monthly_budget_inr: number;
  usd_to_inr_rate: number;
  budget_percent: number;
  alert_level: BudgetAlertLevel;
  calls_blocked: boolean;
  block_on_budget_reached: boolean;
  model_breakdown: Array<{
    tier: ModelTier;
    model_name: string | null;
    requests: number;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number;
    cost_inr: number;
  }>;
}

function mapUser(raw: RawUser): AuthUser {
  return {
    id: raw.id,
    email: raw.email,
    fullName: raw.full_name,
    isActive: raw.is_active,
    createdAt: raw.created_at,
  };
}

export function mapMessage(raw: RawMessage): ChatMessage {
  return {
    id: raw.id,
    conversationId: raw.conversation_id,
    role: raw.role,
    content: raw.content,
    modelTier: (raw.model_tier as ModelTier | null) ?? null,
    modelId: raw.model_id,
    inputTokens: raw.input_tokens,
    outputTokens: raw.output_tokens,
    estimatedCostUsd: raw.estimated_cost_usd,
    estimatedCostInr: raw.estimated_cost_inr,
    createdAt: raw.created_at,
  };
}

export function mapConversation(raw: RawConversation, messagesLoaded = false): Conversation {
  return {
    id: raw.id,
    title: raw.title,
    mode: raw.mode as AIModeKey,
    modelTier: raw.model_tier as ModelTier,
    isArchived: raw.is_archived,
    messageCount: raw.message_count,
    messages: raw.messages ? raw.messages.map(mapMessage) : [],
    messagesLoaded: messagesLoaded || Boolean(raw.messages),
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

function mapModel(raw: RawModel): ModelInfo {
  const base = MODEL_TIER_MAP[raw.tier];
  return {
    tier: raw.tier,
    displayName: raw.display_name || base?.displayName || raw.tier,
    subtitle: base?.subtitle || '',
    bestFor: raw.description || base?.bestFor || '',
    modelId: raw.model_id,
    configured: raw.configured,
    isEnabled: raw.is_enabled,
    inputPricePerMUsd: raw.input_price_per_m_usd,
    outputPricePerMUsd: raw.output_price_per_m_usd,
    maxOutputTokens: raw.max_output_tokens,
  };
}

function mapSettings(raw: RawSettings, reachable: boolean): AppSettings {
  return {
    defaultModelTier: raw.default_model_tier,
    theme: raw.theme,
    monthlyBudgetInr: raw.monthly_budget_inr,
    blockCallsOnBudgetReached: raw.block_on_budget_reached,
    maxOutputTokens: raw.max_output_tokens,
    temperature: raw.temperature,
    streamResponses: raw.stream_responses,
    usdToInrRate: raw.usd_to_inr_rate,
    warnThreshold1: raw.warn_threshold_1,
    warnThreshold2: raw.warn_threshold_2,
    hardLimitThreshold: raw.hard_limit_threshold,
    backendApiConfigured: raw.anthropic_api_configured,
    backendReachable: reachable,
  };
}

function mapUsageSummary(raw: RawUsageSummary): UsageSummary {
  return {
    monthLabel: raw.month_label,
    dailyTokens: raw.daily_tokens,
    dailyCostInr: raw.daily_cost_inr,
    monthlyInputTokens: raw.monthly_input_tokens,
    monthlyOutputTokens: raw.monthly_output_tokens,
    monthlyCostUsd: raw.monthly_cost_usd,
    monthlyCostInr: raw.monthly_cost_inr,
    allTimeRequests: raw.all_time_requests ?? 0,
    allTimeTokens: raw.all_time_tokens ?? 0,
    allTimeCostUsd: raw.all_time_cost_usd ?? 0,
    allTimeCostInr: raw.all_time_cost_inr ?? 0,
    monthlyBudgetInr: raw.monthly_budget_inr,
    usdToInrRate: raw.usd_to_inr_rate,
    budgetPercent: raw.budget_percent,
    alertLevel: raw.alert_level,
    callsBlocked: raw.calls_blocked,
    blockOnBudgetReached: raw.block_on_budget_reached,
    modelBreakdown: raw.model_breakdown.map((b) => ({
      tier: b.tier,
      modelName: b.model_name,
      requests: b.requests,
      inputTokens: b.input_tokens,
      outputTokens: b.output_tokens,
      costUsd: b.cost_usd,
      costInr: b.cost_inr,
    })),
  };
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  try {
    const data = await res.json();
    const err = data?.error;
    if (err && typeof err.message === 'string') {
      return new ApiError(err.message, res.status, String(err.code || 'api_error'));
    }
    if (typeof data?.detail === 'string') {
      return new ApiError(data.detail, res.status, 'http_error');
    }
  } catch {
    // non-JSON response
  }
  return new ApiError(`Request failed with status ${res.status}.`, res.status, 'http_error');
}

async function apiFetch<T>(path: string, options: RequestInit = {}, auth = true): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  } catch {
    throw new ApiError(
      'Unable to reach the FastAPI backend. Start it on port 8000 and retry.',
      0,
      'network_error'
    );
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

// --- Health ---

export async function checkBackendHealth(): Promise<HealthStatus> {
  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 2000);
    const rootBase = API_BASE_URL.replace(/\/api\/v1$/, '');
    const res = await fetch(`${rootBase}/health`, { signal: controller.signal });
    window.clearTimeout(timeoutId);
    if (!res.ok) return { reachable: false, anthropicApiConfigured: false };
    const data = await res.json();
    return {
      reachable: true,
      anthropicApiConfigured: Boolean(data?.anthropic_api_configured),
      database: data?.database,
    };
  } catch {
    return { reachable: false, anthropicApiConfigured: false };
  }
}

// --- Auth ---

export async function registerAccount(input: {
  email: string;
  fullName: string;
  password: string;
}): Promise<{ accessToken: string; user: AuthUser }> {
  const raw = await apiFetch<{ access_token: string; user: RawUser }>(
    '/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({
        email: input.email,
        full_name: input.fullName,
        password: input.password,
      }),
    },
    false
  );
  return { accessToken: raw.access_token, user: mapUser(raw.user) };
}

export async function loginAccount(input: {
  email: string;
  password: string;
}): Promise<{ accessToken: string; user: AuthUser }> {
  const raw = await apiFetch<{ access_token: string; user: RawUser }>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    false
  );
  return { accessToken: raw.access_token, user: mapUser(raw.user) };
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const raw = await apiFetch<RawUser>('/auth/me');
  return mapUser(raw);
}

export async function changePasswordApi(
  currentPassword: string,
  newPassword: string
): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });
}

// --- Models, Settings & Usage ---

export async function fetchModels(): Promise<ModelInfo[]> {
  const raw = await apiFetch<RawModel[]>('/models');
  return raw.map(mapModel);
}

export async function fetchSettings(): Promise<AppSettings> {
  const raw = await apiFetch<RawSettings>('/settings');
  return mapSettings(raw, true);
}

export async function updateSettingsApi(patch: Partial<AppSettings>): Promise<AppSettings> {
  const payload: Record<string, unknown> = {};
  if (patch.defaultModelTier !== undefined) payload.default_model_tier = patch.defaultModelTier;
  if (patch.theme !== undefined) payload.theme = patch.theme;
  if (patch.monthlyBudgetInr !== undefined) payload.monthly_budget_inr = patch.monthlyBudgetInr;
  if (patch.blockCallsOnBudgetReached !== undefined)
    payload.block_on_budget_reached = patch.blockCallsOnBudgetReached;
  if (patch.maxOutputTokens !== undefined) payload.max_output_tokens = patch.maxOutputTokens;
  if (patch.temperature !== undefined) payload.temperature = patch.temperature;
  if (patch.streamResponses !== undefined) payload.stream_responses = patch.streamResponses;

  const raw = await apiFetch<RawSettings>('/settings', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return mapSettings(raw, true);
}

export async function fetchUsageSummary(month?: string): Promise<UsageSummary> {
  const qs = month ? `?month=${encodeURIComponent(month)}` : '';
  const raw = await apiFetch<RawUsageSummary>(`/usage/summary${qs}`);
  return mapUsageSummary(raw);
}

export async function fetchDailyUsage(month?: string): Promise<DailyUsagePoint[]> {
  const qs = month ? `?month=${encodeURIComponent(month)}` : '';
  const raw = await apiFetch<
    Array<{
      date: string;
      requests: number;
      input_tokens: number;
      output_tokens: number;
      cost_usd: number;
      cost_inr: number;
    }>
  >(`/usage/daily${qs}`);
  return raw.map((d) => ({
    date: d.date,
    requests: d.requests,
    inputTokens: d.input_tokens,
    outputTokens: d.output_tokens,
    costUsd: d.cost_usd,
    costInr: d.cost_inr,
  }));
}

export async function fetchUsageLogs(modelTier?: ModelTier): Promise<UsageLogEntry[]> {
  const qs = modelTier ? `?model_tier=${encodeURIComponent(modelTier)}&limit=100` : '?limit=100';
  const raw = await apiFetch<
    Array<{
      id: string;
      conversation_id: string | null;
      message_id: string | null;
      model_tier: ModelTier;
      model_name: string;
      input_tokens: number;
      output_tokens: number;
      input_price_per_m_usd: number;
      output_price_per_m_usd: number;
      usd_to_inr_rate: number;
      estimated_cost_usd: number;
      estimated_cost_inr: number;
      status: string;
      error_code: string | null;
      created_at: string;
    }>
  >(`/usage/logs${qs}`);
  return raw.map((r) => ({
    id: r.id,
    conversationId: r.conversation_id,
    messageId: r.message_id,
    modelTier: r.model_tier,
    modelName: r.model_name,
    inputTokens: r.input_tokens,
    outputTokens: r.output_tokens,
    inputPricePerMUsd: r.input_price_per_m_usd,
    outputPricePerMUsd: r.output_price_per_m_usd,
    usdToInrRate: r.usd_to_inr_rate,
    estimatedCostUsd: r.estimated_cost_usd,
    estimatedCostInr: r.estimated_cost_inr,
    status: r.status,
    errorCode: r.error_code,
    createdAt: r.created_at,
  }));
}

export async function downloadUsageCsv(month?: string): Promise<void> {
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const qs = month ? `?month=${encodeURIComponent(month)}` : '';
  const res = await fetch(`${API_BASE_URL}/usage/export${qs}`, { headers });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = month ? `dinesh-ai-usage-${month}.csv` : 'dinesh-ai-usage-all.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// --- Conversations ---

export async function fetchConversations(params?: {
  search?: string;
  mode?: AIModeKey;
}): Promise<Conversation[]> {
  const query = new URLSearchParams();
  if (params?.search?.trim()) query.set('search', params.search.trim());
  if (params?.mode) query.set('mode', params.mode);
  const qs = query.toString();
  const raw = await apiFetch<RawConversation[]>(`/conversations${qs ? `?${qs}` : ''}`);
  return raw.map((c) => mapConversation(c, false));
}

export async function fetchConversationDetail(conversationId: string): Promise<Conversation> {
  const raw = await apiFetch<RawConversation>(`/conversations/${encodeURIComponent(conversationId)}`);
  return mapConversation(raw, true);
}

export async function renameConversationApi(
  conversationId: string,
  title: string
): Promise<Conversation> {
  const raw = await apiFetch<RawConversation>(
    `/conversations/${encodeURIComponent(conversationId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    }
  );
  return mapConversation(raw, false);
}

export async function deleteConversationApi(conversationId: string): Promise<void> {
  await apiFetch<void>(`/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
  });
}

// --- Chat (Non-streaming & SSE Streaming) ---

export interface ChatRequestPayload {
  conversationId?: string | null;
  message?: string;
  mode?: AIModeKey;
  modelTier?: ModelTier;
  maxOutputTokens?: number;
  temperature?: number;
  fileIds?: string[];
  regenerate?: boolean;
}

export interface ChatTurnResult {
  conversation: Conversation;
  userMessage?: ChatMessage;
  assistantMessage: ChatMessage;
  usageSummary: UsageSummary;
  stopReason?: string | null;
}

function buildChatBody(input: ChatRequestPayload): string {
  const body: Record<string, unknown> = {
    regenerate: Boolean(input.regenerate),
  };
  if (input.conversationId) body.conversation_id = input.conversationId;
  if (input.message !== undefined) body.message = input.message;
  if (input.mode) body.mode = input.mode;
  if (input.modelTier) body.model_tier = input.modelTier;
  if (input.maxOutputTokens !== undefined) body.max_output_tokens = input.maxOutputTokens;
  if (input.temperature !== undefined) body.temperature = input.temperature;
  if (input.fileIds && input.fileIds.length > 0) body.file_ids = input.fileIds;
  return JSON.stringify(body);
}

export async function sendChatMessage(input: ChatRequestPayload): Promise<ChatTurnResult> {
  const raw = await apiFetch<{
    conversation: RawConversation;
    user_message: RawMessage;
    assistant_message: RawMessage;
    usage_summary: RawUsageSummary;
    stop_reason: string | null;
  }>('/chat', {
    method: 'POST',
    body: buildChatBody(input),
  });
  return {
    conversation: mapConversation(raw.conversation, true),
    userMessage: mapMessage(raw.user_message),
    assistantMessage: mapMessage(raw.assistant_message),
    usageSummary: mapUsageSummary(raw.usage_summary),
    stopReason: raw.stop_reason,
  };
}

export interface StreamHandlers {
  onMeta?: (payload: {
    conversation: Conversation;
    userMessage: ChatMessage;
    modelTier: ModelTier;
    modelId: string | null;
  }) => void;
  onDelta?: (textChunk: string) => void;
  onDone?: (payload: ChatTurnResult) => void;
  onError?: (err: { code: string; message: string }) => void;
  signal?: AbortSignal;
}

export async function streamChatMessage(
  input: ChatRequestPayload,
  handlers: StreamHandlers
): Promise<void> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/chat/stream`, {
      method: 'POST',
      headers,
      body: buildChatBody(input),
      signal: handlers.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(
      'Unable to reach the FastAPI backend. Start it on port 8000 and retry.',
      0,
      'network_error'
    );
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  if (!res.body) {
    throw new ApiError('Streaming response body was empty.', 502, 'stream_empty');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const dispatchEvent = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
    } catch {
      return;
    }

    if (eventName === 'meta' && handlers.onMeta) {
      handlers.onMeta({
        conversation: mapConversation(parsed.conversation as RawConversation, true),
        userMessage: mapMessage(parsed.user_message as RawMessage),
        modelTier: parsed.model_tier as ModelTier,
        modelId: (parsed.model_id as string | null) ?? null,
      });
    } else if (eventName === 'delta' && handlers.onDelta) {
      handlers.onDelta(String(parsed.text ?? ''));
    } else if (eventName === 'done' && handlers.onDone) {
      handlers.onDone({
        conversation: mapConversation(parsed.conversation as RawConversation, true),
        assistantMessage: mapMessage(parsed.assistant_message as RawMessage),
        usageSummary: mapUsageSummary(parsed.usage_summary as RawUsageSummary),
        stopReason: (parsed.stop_reason as string | null) ?? null,
      });
    } else if (eventName === 'error' && handlers.onError) {
      handlers.onError({
        code: String(parsed.code ?? 'stream_error'),
        message: String(parsed.message ?? 'Streaming error occurred.'),
      });
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let separatorIdx = buffer.indexOf('\n\n');
    while (separatorIdx !== -1) {
      const block = buffer.slice(0, separatorIdx);
      buffer = buffer.slice(separatorIdx + 2);
      if (block.trim()) {
        dispatchEvent(block);
      }
      separatorIdx = buffer.indexOf('\n\n');
    }
  }
  if (buffer.trim()) {
    dispatchEvent(buffer);
  }
}

// --- Job Applications & Live Search ---

interface RawJob {
  id: string;
  company: string;
  role: string;
  location: string | null;
  job_url: string | null;
  salary_range: string | null;
  status: JobStatus;
  match_score: number | null;
  notes: string | null;
  applied_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapJob(raw: RawJob): JobApplication {
  return {
    id: raw.id,
    company: raw.company,
    role: raw.role,
    location: raw.location,
    jobUrl: raw.job_url,
    salaryRange: raw.salary_range,
    status: raw.status,
    matchScore: raw.match_score,
    notes: raw.notes,
    appliedAt: raw.applied_at,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

export async function fetchJobs(statusFilter?: JobStatus): Promise<JobApplication[]> {
  const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
  const raw = await apiFetch<RawJob[]>(`/jobs${qs}`);
  return raw.map(mapJob);
}

export async function createJobApi(input: {
  company: string;
  role: string;
  location?: string;
  salaryRange?: string;
  status?: JobStatus;
  matchScore?: number;
  notes?: string;
}): Promise<JobApplication> {
  const raw = await apiFetch<RawJob>('/jobs', {
    method: 'POST',
    body: JSON.stringify({
      company: input.company,
      role: input.role,
      location: input.location || null,
      salary_range: input.salaryRange || null,
      status: input.status || 'saved',
      match_score: input.matchScore ?? null,
      notes: input.notes || null,
    }),
  });
  return mapJob(raw);
}

export async function updateJobApi(
  jobId: string,
  patch: Partial<{ status: JobStatus; matchScore: number | null; notes: string | null }>
): Promise<JobApplication> {
  const body: Record<string, unknown> = {};
  if (patch.status !== undefined) body.status = patch.status;
  if (patch.matchScore !== undefined) body.match_score = patch.matchScore;
  if (patch.notes !== undefined) body.notes = patch.notes;
  const raw = await apiFetch<RawJob>(`/jobs/${encodeURIComponent(jobId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return mapJob(raw);
}

export async function deleteJobApi(jobId: string): Promise<void> {
  await apiFetch<void>(`/jobs/${encodeURIComponent(jobId)}`, { method: 'DELETE' });
}

export async function searchLiveJobsApi(query: string, location?: string): Promise<unknown> {
  const qs = new URLSearchParams({ query });
  if (location?.trim()) qs.set('location', location.trim());
  return apiFetch(`/jobs/search?${qs.toString()}`);
}

// --- Learning Progress ---

interface RawLearning {
  id: string;
  topic: string;
  category: string;
  difficulty: LearningDifficulty;
  status: LearningStatus;
  progress_percent: number;
  quiz_score: number | null;
  notes: string | null;
  last_studied_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapLearning(raw: RawLearning): LearningProgressItem {
  return {
    id: raw.id,
    topic: raw.topic,
    category: raw.category,
    difficulty: raw.difficulty,
    status: raw.status,
    progressPercent: raw.progress_percent,
    quizScore: raw.quiz_score,
    notes: raw.notes,
    lastStudiedAt: raw.last_studied_at,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

export async function fetchLearningItems(): Promise<LearningProgressItem[]> {
  const raw = await apiFetch<RawLearning[]>('/learning');
  return raw.map(mapLearning);
}

export async function createLearningItemApi(input: {
  topic: string;
  category: string;
  difficulty: LearningDifficulty;
  status?: LearningStatus;
  progressPercent?: number;
}): Promise<LearningProgressItem> {
  const raw = await apiFetch<RawLearning>('/learning', {
    method: 'POST',
    body: JSON.stringify({
      topic: input.topic,
      category: input.category,
      difficulty: input.difficulty,
      status: input.status || 'in_progress',
      progress_percent: input.progressPercent ?? 0,
    }),
  });
  return mapLearning(raw);
}

export async function updateLearningItemApi(
  id: string,
  patch: Partial<{ status: LearningStatus; progressPercent: number; quizScore: number | null }>
): Promise<LearningProgressItem> {
  const body: Record<string, unknown> = {};
  if (patch.status !== undefined) body.status = patch.status;
  if (patch.progressPercent !== undefined) body.progress_percent = patch.progressPercent;
  if (patch.quizScore !== undefined) body.quiz_score = patch.quizScore;
  const raw = await apiFetch<RawLearning>(`/learning/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return mapLearning(raw);
}

export async function deleteLearningItemApi(id: string): Promise<void> {
  await apiFetch<void>(`/learning/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// --- File Uploads ---

export interface UploadedFileDto {
  id: string;
  conversationId: string | null;
  name: string;
  mimeType: string;
  sizeBytes: number;
  extractedTextPreview: string | null;
  createdAt: string;
}

export async function uploadFileApi(
  file: File,
  conversationId?: string | null
): Promise<UploadedFileDto> {
  const token = getStoredToken();
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const form = new FormData();
  form.append('file', file);
  if (conversationId) {
    form.append('conversation_id', conversationId);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/files/upload`, {
      method: 'POST',
      headers,
      body: form,
    });
  } catch {
    throw new ApiError('Unable to reach backend to upload file.', 0, 'network_error');
  }
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  const raw = (await res.json()) as {
    id: string;
    conversation_id: string | null;
    original_filename: string;
    mime_type: string;
    size_bytes: number;
    extracted_text_preview: string | null;
    created_at: string;
  };
  return {
    id: raw.id,
    conversationId: raw.conversation_id,
    name: raw.original_filename,
    mimeType: raw.mime_type,
    sizeBytes: raw.size_bytes,
    extractedTextPreview: raw.extracted_text_preview,
    createdAt: raw.created_at,
  };
}

export async function deleteFileApi(fileId: string): Promise<void> {
  await apiFetch<void>(`/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' });
}

// --- External Media Providers (Phase 10) ---

export interface MediaGenerationResponse {
  provider: string;
  kind: 'image' | 'video';
  status: string;
  url: string | null;
  job_id: string | null;
  message: string | null;
}

export async function generateImageApi(input: {
  prompt: string;
  negativePrompt?: string;
  aspectRatio: '16:9' | '1:1' | '9:16' | '4:5';
}): Promise<MediaGenerationResponse> {
  return apiFetch<MediaGenerationResponse>('/media/image', {
    method: 'POST',
    body: JSON.stringify({
      prompt: input.prompt,
      negative_prompt: input.negativePrompt || null,
      aspect_ratio: input.aspectRatio,
    }),
  });
}

export async function generateVideoApi(input: {
  provider: 'runway' | 'kling';
  prompt: string;
  durationSeconds: number;
}): Promise<MediaGenerationResponse> {
  return apiFetch<MediaGenerationResponse>('/media/video', {
    method: 'POST',
    body: JSON.stringify({
      provider: input.provider,
      prompt: input.prompt,
      duration_seconds: input.durationSeconds,
    }),
  });
}
