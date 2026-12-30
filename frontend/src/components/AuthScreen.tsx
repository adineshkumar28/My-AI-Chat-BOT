import { useState, type FormEvent } from 'react';
import { Loader2, Moon, ShieldCheck, ShieldAlert, Sparkles, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { ApiError } from '../lib/api';

interface AuthScreenProps {
  backendReachable: boolean;
  anthropicApiConfigured: boolean;
}

export function AuthScreen({ backendReachable, anthropicApiConfigured }: AuthScreenProps) {
  const { login, register } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register(fullName.trim(), email.trim(), password);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Authentication failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center bg-surface-secondary px-4 py-10 text-content">
      <button
        type="button"
        onClick={toggleTheme}
        className="fixed right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-content-secondary hover:bg-surface-hover hover:text-content transition-colors"
        aria-label="Toggle theme"
      >
        {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-white">
            <Sparkles className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-content">Dinesh AI</h1>
          <p className="mt-1 text-sm text-content-secondary">
            Personal Multi-Model AI Workspace · Powered by Anthropic Claude
          </p>
        </div>

        {/* Backend status badge */}
        <div className="flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-content-secondary">
          {backendReachable ? (
            <>
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                Backend online ·{' '}
                {anthropicApiConfigured
                  ? 'Claude API key configured'
                  : 'Set ANTHROPIC_API_KEY in backend/.env for live AI'}
              </span>
            </>
          ) : (
            <>
              <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Backend offline — start FastAPI on port 8000 to sign in</span>
            </>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6 shadow-subtle space-y-5">
          <div className="grid grid-cols-2 rounded-lg bg-surface-tertiary p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-md py-1.5 transition-colors ${
                mode === 'login'
                  ? 'bg-surface text-content shadow-subtle'
                  : 'text-content-muted hover:text-content'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-md py-1.5 transition-colors ${
                mode === 'register'
                  ? 'bg-surface text-content shadow-subtle'
                  : 'text-content-muted hover:text-content'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-content-secondary">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Dinesh"
                  className="w-full rounded-lg border border-line bg-surface-secondary px-3 py-2 text-sm text-content placeholder:text-content-muted focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/15"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-content-secondary">
                Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-line bg-surface-secondary px-3 py-2 text-sm text-content placeholder:text-content-muted focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/15"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-content-secondary">
                Password
              </label>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : '••••••••'}
                className="w-full rounded-lg border border-line bg-surface-secondary px-3 py-2 text-sm text-content placeholder:text-content-muted focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/15"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60 transition-colors"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
            </button>
          </form>
        </div>

        <p className="text-center text-[11px] text-content-muted">
          Passwords are hashed with Argon2. Anthropic API keys stay strictly on the backend.
        </p>
      </div>
    </div>
  );
}
