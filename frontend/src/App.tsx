import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import type {
  ActiveView,
  AIModeKey,
  AppSettings,
  AttachedFile,
  ChatMessage,
  Conversation,
  ModelInfo,
  ModelTier,
  UsageSummary,
} from './types';
import { AI_MODE_MAP } from './config/modes';
import { DEFAULT_MODEL_REGISTRY } from './config/models';
import {
  ApiError,
  checkBackendHealth,
  deleteConversationApi,
  fetchConversationDetail,
  fetchConversations,
  fetchModels,
  fetchSettings,
  fetchUsageSummary,
  renameConversationApi,
  sendChatMessage,
  streamChatMessage,
  updateSettingsApi,
} from './lib/api';
import { generateId } from './lib/utils';
import { useAuth } from './context/AuthContext';
import { useTheme } from './context/ThemeContext';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardHome } from './components/DashboardHome';
import { ChatMessageBubble } from './components/ChatMessageBubble';
import { ChatComposer } from './components/ChatComposer';
import { ChatHistoryPage } from './pages/ChatHistoryPage';
import { SettingsPage } from './pages/SettingsPage';
import { UsagePage } from './pages/UsagePage';

const DEFAULT_SETTINGS: AppSettings = {
  defaultModelTier: 'sonnet',
  theme: 'system',
  monthlyBudgetInr: 1000,
  blockCallsOnBudgetReached: true,
  maxOutputTokens: 2048,
  temperature: 0.7,
  streamResponses: true,
  usdToInrRate: 85.0,
  warnThreshold1: 0.7,
  warnThreshold2: 0.9,
  hardLimitThreshold: 1.0,
  backendApiConfigured: false,
  backendReachable: false,
};

const EMPTY_USAGE: UsageSummary = {
  monthLabel: '',
  dailyTokens: 0,
  dailyCostInr: 0,
  monthlyInputTokens: 0,
  monthlyOutputTokens: 0,
  monthlyCostInr: 0,
  monthlyCostUsd: 0,
  allTimeRequests: 0,
  allTimeTokens: 0,
  allTimeCostUsd: 0,
  allTimeCostInr: 0,
  monthlyBudgetInr: 1000,
  usdToInrRate: 85.0,
  budgetPercent: 0,
  alertLevel: 'ok',
  callsBlocked: false,
  blockOnBudgetReached: true,
  modelBreakdown: DEFAULT_MODEL_REGISTRY.map((m) => ({
    tier: m.tier,
    modelName: null,
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    costInr: 0,
    requests: 0,
  })),
};

export default function App() {
  const { user, token, isLoading: authLoading, logout } = useAuth();
  const { setTheme } = useTheme();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>('chat');
  const [activeMode, setActiveMode] = useState<AIModeKey>('general');
  const [models, setModels] = useState<ModelInfo[]>(DEFAULT_MODEL_REGISTRY);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [usage, setUsage] = useState<UsageSummary>(EMPTY_USAGE);
  const [selectedModelTier, setSelectedModelTier] = useState<ModelTier>('sonnet');
  const [bannerError, setBannerError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const settingsSaveTimerRef = useRef<number | null>(null);

  const activeConversation = conversations.find((c) => c.id === activeConversationId) ?? null;
  const currentModeConfig = AI_MODE_MAP[activeConversation?.mode ?? activeMode] ?? AI_MODE_MAP.general;

  // Check backend health on mount
  useEffect(() => {
    let cancelled = false;
    checkBackendHealth().then((health) => {
      if (!cancelled) {
        setSettings((prev) => ({
          ...prev,
          backendReachable: health.reachable,
          backendApiConfigured: health.anthropicApiConfigured,
        }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleApiError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        return;
      }
      if (err instanceof ApiError) {
        setBannerError(err.message);
      } else {
        setBannerError('An unexpected error occurred.');
      }
    },
    [logout]
  );

  // Hydrate models, settings, usage, and conversations after login
  useEffect(() => {
    if (!user || !token) {
      setConversations([]);
      setActiveConversationId(null);
      setUsage(EMPTY_USAGE);
      setModels(DEFAULT_MODEL_REGISTRY);
      return;
    }

    let cancelled = false;
    Promise.all([
      fetchModels(),
      fetchSettings(),
      fetchUsageSummary(),
      fetchConversations(),
    ])
      .then(([loadedModels, loadedSettings, loadedUsage, loadedConvs]) => {
        if (cancelled) return;
        setModels(loadedModels);
        setSettings(loadedSettings);
        setSelectedModelTier(loadedSettings.defaultModelTier);
        setUsage(loadedUsage);
        setConversations(loadedConvs);
        setTheme(loadedSettings.theme);
        setBannerError(null);
      })
      .catch((err) => {
        if (!cancelled) handleApiError(err);
      });

    return () => {
      cancelled = true;
    };
  }, [user, token, handleApiError, setTheme]);

  // Debounced server-side search across conversation titles & message contents
  useEffect(() => {
    if (!user || !token) return;
    const handle = window.setTimeout(() => {
      fetchConversations({ search: searchQuery || undefined })
        .then((list) => {
          setConversations((prev) => {
            const existingMap = new Map(prev.map((c) => [c.id, c]));
            return list.map((item) => {
              const cached = existingMap.get(item.id);
              if (cached && cached.messagesLoaded) {
                return {
                  ...item,
                  messages: cached.messages,
                  messagesLoaded: true,
                };
              }
              return item;
            });
          });
        })
        .catch(() => {
          // keep existing list on transient search errors
        });
    }, 250);

    return () => window.clearTimeout(handle);
  }, [searchQuery, user, token]);

  // Auto-scroll chat feed
  useEffect(() => {
    if (activeConversation && activeView === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeConversation?.messages.length, isGenerating, activeView]);

  const upsertConversation = (updated: Conversation, mergeMessages = false) => {
    setConversations((prev) => {
      const idx = prev.findIndex((c) => c.id === updated.id);
      if (idx === -1) return [updated, ...prev];
      const existing = prev[idx];
      const merged: Conversation = {
        ...existing,
        ...updated,
        messages: mergeMessages ? updated.messages : existing.messages,
        messagesLoaded: mergeMessages ? true : existing.messagesLoaded,
      };
      const rest = prev.filter((c) => c.id !== updated.id);
      return [merged, ...rest];
    });
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    if (patch.defaultModelTier && !activeConversationId) {
      setSelectedModelTier(patch.defaultModelTier);
    }
    if (patch.monthlyBudgetInr !== undefined) {
      const b = patch.monthlyBudgetInr;
      setUsage((prev) => ({
        ...prev,
        monthlyBudgetInr: b,
        budgetPercent: b > 0 ? Math.round((prev.monthlyCostInr / b) * 10000) / 100 : 0,
      }));
    }

    if (settingsSaveTimerRef.current) {
      window.clearTimeout(settingsSaveTimerRef.current);
    }
    setSaveStatus('saving');
    settingsSaveTimerRef.current = window.setTimeout(() => {
      updateSettingsApi(patch)
        .then((saved) => {
          setSettings(saved);
          setSaveStatus('saved');
          fetchUsageSummary().then(setUsage).catch(() => {});
          window.setTimeout(() => setSaveStatus('idle'), 2000);
        })
        .catch((err) => {
          setSaveStatus('error');
          handleApiError(err);
        });
    }, 300);
  };

  const handleNewChat = (mode?: AIModeKey) => {
    abortControllerRef.current?.abort();
    setIsGenerating(false);
    const nextMode = mode ?? activeMode;
    setActiveMode(nextMode);
    setActiveConversationId(null);
    setActiveView('chat');
    setDraft('');
    setBannerError(null);
    setSelectedModelTier(AI_MODE_MAP[nextMode]?.defaultTier ?? settings.defaultModelTier);
  };

  const handleSelectMode = (mode: AIModeKey) => {
    abortControllerRef.current?.abort();
    setIsGenerating(false);
    setActiveMode(mode);
    setActiveConversationId(null);
    setActiveView('chat');
    setBannerError(null);
    setSelectedModelTier(AI_MODE_MAP[mode]?.defaultTier ?? settings.defaultModelTier);
  };

  const handleSelectConversation = async (id: string) => {
    abortControllerRef.current?.abort();
    setIsGenerating(false);
    setActiveConversationId(id);
    setActiveView('chat');
    setBannerError(null);

    const cached = conversations.find((c) => c.id === id);
    if (cached) {
      setActiveMode(cached.mode);
      setSelectedModelTier(cached.modelTier);
    }

    setLoadingConversation(true);
    try {
      const detail = await fetchConversationDetail(id);
      upsertConversation(detail, true);
      setActiveMode(detail.mode);
      setSelectedModelTier(detail.modelTier);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingConversation(false);
    }
  };

  const handleRenameConversation = async (id: string, title: string) => {
    try {
      const updated = await renameConversationApi(id, title);
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, title: updated.title, updatedAt: updated.updatedAt } : c))
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await deleteConversationApi(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        setActiveConversationId(null);
      }
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleStopGeneration = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsGenerating(false);
    if (activeConversationId) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversationId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.isStreaming
                    ? {
                        ...m,
                        isStreaming: false,
                        content: m.content || '*(Generation stopped)*',
                      }
                    : m
                ),
              }
            : c
        )
      );
    }
  };

  const executeChatTurn = async (options: {
    text?: string;
    regenerate?: boolean;
    attachments?: AttachedFile[];
  }) => {
    const isRegen = Boolean(options.regenerate);
    const trimmed = (options.text ?? '').trim();
    if (!isRegen && !trimmed && (!options.attachments || options.attachments.length === 0)) {
      return;
    }

    setBannerError(null);
    setIsGenerating(true);

    const existingConvId = activeConversationId;
    const tempConvId = existingConvId ?? `temp-${generateId()}`;
    const tempUserId = `temp-user-${generateId()}`;
    const tempAssistantId = `temp-assistant-${generateId()}`;
    const now = new Date().toISOString();

    const optimisticUserMsg: ChatMessage | null = isRegen
      ? null
      : {
          id: tempUserId,
          conversationId: tempConvId,
          role: 'user',
          content: trimmed || `Attached ${options.attachments?.length ?? 0} file(s).`,
          attachments: options.attachments,
          createdAt: now,
        };

    const optimisticAssistantMsg: ChatMessage = {
      id: tempAssistantId,
      conversationId: tempConvId,
      role: 'assistant',
      content: '',
      modelTier: selectedModelTier,
      isStreaming: true,
      createdAt: now,
    };

    if (!isRegen) {
      setDraft('');
      if (existingConvId) {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === existingConvId
              ? {
                  ...c,
                  messages: [...c.messages, optimisticUserMsg!, optimisticAssistantMsg],
                  updatedAt: now,
                }
              : c
          )
        );
      } else {
        const titlePreview = trimmed || options.attachments?.[0]?.name || 'New Chat';
        const tempConv: Conversation = {
          id: tempConvId,
          title: titlePreview.length > 52 ? `${titlePreview.slice(0, 52)}…` : titlePreview,
          mode: activeMode,
          modelTier: selectedModelTier,
          messageCount: 1,
          messages: [optimisticUserMsg!, optimisticAssistantMsg],
          messagesLoaded: true,
          createdAt: now,
          updatedAt: now,
        };
        setConversations((prev) => [tempConv, ...prev]);
        setActiveConversationId(tempConvId);
      }
      setActiveView('chat');
    } else if (existingConvId) {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== existingConvId) return c;
          const withoutLastAssistant =
            c.messages.length > 0 && c.messages[c.messages.length - 1].role === 'assistant'
              ? c.messages.slice(0, -1)
              : c.messages;
          return {
            ...c,
            messages: [...withoutLastAssistant, optimisticAssistantMsg],
            updatedAt: now,
          };
        })
      );
    }

    const requestPayload = {
      conversationId: existingConvId,
      message: isRegen ? undefined : trimmed || 'Please analyze the attached file(s).',
      mode: activeMode,
      modelTier: selectedModelTier,
      maxOutputTokens: settings.maxOutputTokens,
      temperature: settings.temperature,
      fileIds: options.attachments?.map((a) => a.id),
      regenerate: isRegen,
    };

    const removeTempConvIfUnsaved = (errorMsg: string, errorCode: string) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== tempConvId && c.id !== resolvedConvId) return c;
          return {
            ...c,
            messages: c.messages.map((m) =>
              m.id === tempAssistantId
                ? {
                    ...m,
                    isStreaming: false,
                    isError: true,
                    errorCode,
                    content: errorMsg,
                  }
                : m
            ),
          };
        })
      );
    };

    let resolvedConvId = existingConvId ?? tempConvId;

    try {
      if (settings.streamResponses) {
        const controller = new AbortController();
        abortControllerRef.current = controller;

        await streamChatMessage(requestPayload, {
          signal: controller.signal,
          onMeta: ({ conversation, userMessage, modelTier, modelId }) => {
            resolvedConvId = conversation.id;
            setActiveConversationId(conversation.id);
            setConversations((prev) => {
              const target = prev.find((c) => c.id === tempConvId || c.id === conversation.id);
              const existingMsgs = target ? target.messages : [];
              const nextMsgs = existingMsgs.map((m) => {
                if (m.id === tempUserId) return userMessage;
                if (m.id === tempAssistantId) {
                  return { ...m, conversationId: conversation.id, modelTier, modelId };
                }
                return m;
              });
              const updatedConv: Conversation = {
                ...conversation,
                messages: nextMsgs,
                messagesLoaded: true,
              };
              const others = prev.filter(
                (c) => c.id !== tempConvId && c.id !== conversation.id
              );
              return [updatedConv, ...others];
            });
          },
          onDelta: (chunk) => {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === resolvedConvId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === tempAssistantId ? { ...m, content: m.content + chunk } : m
                      ),
                    }
                  : c
              )
            );
          },
          onDone: ({ conversation, assistantMessage, usageSummary }) => {
            setUsage(usageSummary);
            setConversations((prev) =>
              prev.map((c) =>
                c.id === conversation.id
                  ? {
                      ...c,
                      ...conversation,
                      messages: c.messages.map((m) =>
                        m.id === tempAssistantId ? assistantMessage : m
                      ),
                      messagesLoaded: true,
                    }
                  : c
              )
            );
          },
          onError: ({ code, message }) => {
            removeTempConvIfUnsaved(message, code);
          },
        });
      } else {
        const result = await sendChatMessage(requestPayload);
        resolvedConvId = result.conversation.id;
        setActiveConversationId(result.conversation.id);
        setUsage(result.usageSummary);
        setConversations((prev) => {
          const target = prev.find((c) => c.id === tempConvId || c.id === result.conversation.id);
          const existingMsgs = target ? target.messages : [];
          const nextMsgs = existingMsgs.map((m) => {
            if (m.id === tempUserId && result.userMessage) return result.userMessage;
            if (m.id === tempAssistantId) return result.assistantMessage;
            return m;
          });
          const updatedConv: Conversation = {
            ...result.conversation,
            messages: nextMsgs,
            messagesLoaded: true,
          };
          const others = prev.filter(
            (c) => c.id !== tempConvId && c.id !== result.conversation.id
          );
          return [updatedConv, ...others];
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (err instanceof ApiError) {
        if (err.status === 401) {
          logout();
          return;
        }
        removeTempConvIfUnsaved(err.message, err.code);
      } else {
        removeTempConvIfUnsaved('Unable to complete request. Please try again.', 'unknown_error');
      }
    } finally {
      abortControllerRef.current = null;
      setIsGenerating(false);
    }
  };

  const handleSubmitMessage = (attachments: AttachedFile[]) => {
    if (isGenerating) return;
    void executeChatTurn({ text: draft, attachments });
  };

  const handleRegenerate = () => {
    if (!activeConversation || isGenerating) return;
    void executeChatTurn({ regenerate: true });
  };

  if (authLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-surface text-content-muted">
        <Loader2 className="h-6 w-6 animate-spin text-accent" />
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        backendReachable={settings.backendReachable}
        anthropicApiConfigured={settings.backendApiConfigured}
      />
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-surface text-content">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        user={user}
        activeView={activeView}
        activeMode={activeMode}
        activeConversationId={activeConversationId}
        conversations={conversations}
        searchQuery={searchQuery}
        usage={usage}
        onSearchChange={setSearchQuery}
        onNewChat={handleNewChat}
        onSelectMode={handleSelectMode}
        onSelectConversation={handleSelectConversation}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        onNavigate={setActiveView}
        onLogout={logout}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          activeView={activeView}
          mode={currentModeConfig}
          conversationTitle={activeConversation?.title}
          models={models}
          selectedModelTier={selectedModelTier}
          backendReachable={settings.backendReachable}
          anthropicApiConfigured={settings.backendApiConfigured}
          budgetAlertLevel={usage.alertLevel}
          budgetPercent={usage.budgetPercent}
          onModelChange={setSelectedModelTier}
          onOpenSidebar={() => setSidebarOpen(true)}
          onOpenUsage={() => setActiveView('usage')}
        />

        {bannerError && (
          <div className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300 lg:px-6">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{bannerError}</span>
            </span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="font-medium underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex flex-1 flex-col overflow-y-auto">
          {activeView === 'history' && (
            <ChatHistoryPage
              conversations={conversations}
              onSelectConversation={handleSelectConversation}
              onRenameConversation={handleRenameConversation}
              onDeleteConversation={handleDeleteConversation}
              onNewChat={() => handleNewChat(activeMode)}
            />
          )}

          {activeView === 'usage' && (
            <UsagePage
              usage={usage}
              models={models}
              blockOnBudgetReached={settings.blockCallsOnBudgetReached}
              onOpenSettings={() => setActiveView('settings')}
            />
          )}

          {activeView === 'settings' && (
            <SettingsPage
              settings={settings}
              models={models}
              saveStatus={saveStatus}
              onUpdateSettings={handleUpdateSettings}
              onOpenUsage={() => setActiveView('usage')}
            />
          )}

          {activeView === 'chat' && !activeConversation && (
            <DashboardHome
              mode={currentModeConfig}
              draft={draft}
              onDraftChange={setDraft}
              onSubmit={handleSubmitMessage}
              onSelectPrompt={(prompt) => setDraft(prompt)}
              models={models}
              selectedModelTier={selectedModelTier}
              onModelChange={setSelectedModelTier}
              recentConversations={conversations}
              onSelectConversation={handleSelectConversation}
              onViewAllHistory={() => setActiveView('history')}
            />
          )}

          {activeView === 'chat' && activeConversation && (
            <>
              <div className="flex-1 overflow-y-auto">
                <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6">
                  {loadingConversation && activeConversation.messages.length === 0 ? (
                    <div className="flex items-center justify-center py-12 text-content-muted">
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      <span className="text-sm">Loading conversation...</span>
                    </div>
                  ) : (
                    activeConversation.messages.map((msg, idx) => {
                      const isLatestAssistant =
                        msg.role === 'assistant' &&
                        idx === activeConversation.messages.length - 1;
                      return (
                        <ChatMessageBubble
                          key={msg.id}
                          message={msg}
                          isLatestAssistant={isLatestAssistant}
                          disableRegenerate={isGenerating || usage.callsBlocked}
                          onRegenerate={isLatestAssistant ? handleRegenerate : undefined}
                        />
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>
              </div>

              <div className="border-t border-line-subtle bg-surface px-4 pb-4 pt-3 sm:px-6">
                <div className="mx-auto w-full max-w-3xl space-y-2">
                  {usage.callsBlocked && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                      <span>
                        Monthly budget limit reached (100%). Further API calls are paused.
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveView('settings')}
                        className="font-medium underline shrink-0"
                      >
                        Manage Budget
                      </button>
                    </div>
                  )}
                  <ChatComposer
                    value={draft}
                    onChange={setDraft}
                    onSubmit={handleSubmitMessage}
                    onStop={handleStopGeneration}
                    isGenerating={isGenerating}
                    conversationId={activeConversationId}
                    disabled={usage.callsBlocked && !isGenerating}
                    mode={currentModeConfig}
                    models={models}
                    selectedModelTier={selectedModelTier}
                    onModelChange={setSelectedModelTier}
                  />
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
