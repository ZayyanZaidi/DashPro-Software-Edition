import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import type { AuthMode, OwnerSession } from '../lib/types';

interface OwnerAuthGateProps {
  onAuthenticated: (session: OwnerSession) => void;
}

export default function OwnerAuthGate({ onAuthenticated }: OwnerAuthGateProps) {
  const [mode, setMode] = useState<AuthMode | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchAuthStatus = useCallback(async () => {
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const resp = await fetch('/api/auth/status', { cache: 'no-store' });
      const contentType = resp.headers.get('content-type') || '';
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      if (!contentType.includes('application/json')) {
        throw new Error('Non-JSON response');
      }
      const data = (await resp.json()) as { configured: boolean; mode: AuthMode };
      setMode(data.mode);
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Connection failed';
      setStatusError(
        `Authentication server is unreachable (${detail}). Ensure the Express /api backend is deployed and running to unlock DashPro: Software Edition.`
      );
      setMode(null);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    fetchAuthStatus();
  }, [fetchAuthStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mode || submitting) return;
    setFormError(null);

    const trimmedUser = username.trim();
    if (trimmedUser.length < 3) {
      setFormError('Enter your login handle (at least 3 characters).');
      return;
    }

    if (mode === 'setup_required') {
      if (password.length < 10) {
        setFormError('Choose a password of at least 10 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setFormError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'setup_required' ? '/api/auth/setup' : '/api/auth/login';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ username: trimmedUser, password }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        authenticated?: boolean;
        token?: string;
        owner?: string;
        mode?: 'env' | 'claimed';
        error?: string;
      };

      if (!resp.ok || !data.authenticated || !data.token || !data.owner) {
        if (resp.status === 409) {
          await fetchAuthStatus();
        }
        setFormError(data.error || 'Authentication failed.');
        setSubmitting(false);
        return;
      }

      // Immediately verify issued token against protected session route before unlocking
      const check = await fetch('/api/auth/session', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${data.token}` },
      });
      if (!check.ok) {
        setFormError('Session verification failed.');
        setSubmitting(false);
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated({
        token: data.token,
        owner: data.owner,
        mode: data.mode || 'claimed',
      });
    } catch {
      setFormError('Network error while verifying credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative z-10 min-h-screen w-full max-w-full flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl bg-black/72 backdrop-blur-2xl border border-white/12 p-6 sm:p-8 space-y-6 shadow-2xl min-w-0 overflow-hidden">
        <div className="space-y-2 min-w-0">
          <div className="flex items-center gap-2 text-xs font-mono text-[#A1A1AA]">
            {mode === 'setup_required' ? (
              <KeyRound className="w-3.5 h-3.5 text-[#EAE7E1] shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-[#EAE7E1] shrink-0" />
            )}
            <span className="truncate">
              {mode === 'setup_required'
                ? 'Private Owner Setup · One-Time Claim'
                : 'Owner Access Only · Server Verified'}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#FFFFFF] break-words">
            DashPro: Software Edition
          </h1>
          <p className="text-xs text-[#A1A1AA] leading-relaxed break-words">
            {mode === 'setup_required'
              ? 'Define your personal login handle and password. Credentials are hashed with scrypt on the server and locked after setup.'
              : 'Sign in with your personal owner credentials. Sessions stay strictly in memory and are verified on every API call.'}
          </p>
        </div>

        {loadingStatus ? (
          <div className="py-8 text-center text-xs font-mono text-[#A1A1AA]">
            Checking server authentication status...
          </div>
        ) : statusError ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-red-950/30 border border-red-400/30 p-4 text-xs text-red-200 leading-relaxed break-words">
              {statusError}
            </div>
            <button
              type="button"
              onClick={fetchAuthStatus}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#FFFFFF] text-black py-2.5 text-xs font-medium hover:bg-[#EAE7E1] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Connection
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 min-w-0" autoComplete="off">
            <div className="space-y-1.5 min-w-0">
              <label htmlFor="owner-username" className="block text-xs text-[#A1A1AA]">
                {mode === 'setup_required' ? 'Custom Login Handle' : 'Owner Handle'}
              </label>
              <input
                id="owner-username"
                type="text"
                required
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your private handle or email"
                className="w-full min-w-0 rounded-full bg-white/5 border border-white/15 px-4 py-2.5 text-xs text-[#EAE7E1] placeholder:text-[#71717A] focus:outline-none focus:border-white/50"
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <label htmlFor="owner-password" className="block text-xs text-[#A1A1AA]">
                {mode === 'setup_required' ? 'Custom Password (min 10 chars)' : 'Password'}
              </label>
              <div className="relative min-w-0">
                <input
                  id="owner-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={mode === 'setup_required' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full min-w-0 rounded-full bg-white/5 border border-white/15 pl-4 pr-10 py-2.5 text-xs text-[#EAE7E1] placeholder:text-[#71717A] focus:outline-none focus:border-white/50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-[#FFFFFF] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'setup_required' && (
              <div className="space-y-1.5 min-w-0">
                <label htmlFor="owner-password-confirm" className="block text-xs text-[#A1A1AA]">
                  Confirm Password
                </label>
                <input
                  id="owner-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full min-w-0 rounded-full bg-white/5 border border-white/15 px-4 py-2.5 text-xs text-[#EAE7E1] placeholder:text-[#71717A] focus:outline-none focus:border-white/50"
                />
              </div>
            )}

            {formError && (
              <div className="rounded-2xl bg-red-950/30 border border-red-400/30 px-3.5 py-2.5 text-xs text-red-200 break-words">
                {formError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#FFFFFF] text-black py-2.5 text-xs font-medium hover:bg-[#EAE7E1] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              {submitting
                ? 'Verifying...'
                : mode === 'setup_required'
                ? 'Claim & Unlock Workspace'
                : 'Sign In'}
            </button>

            <p className="text-[11px] text-[#71717A] leading-relaxed break-words">
              {mode === 'env'
                ? 'Enforced via server environment secrets. No credentials exist in client code.'
                : 'Tip: Set DASHPRO_OWNER_USERNAME and DASHPRO_OWNER_PASSWORD in environment secrets to lock credentials across server restarts.'}
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
