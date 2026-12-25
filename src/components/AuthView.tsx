import { useState, type FormEvent } from 'react';
import { ArrowLeft, MailCheck, RefreshCw } from 'lucide-react';
import { Logo } from './Logo';
import { useAuth } from '../contexts/AuthContext';
import { getFriendlyAuthError } from '../lib/firebase';
import type { PublicPage } from '../lib/types';

interface AuthViewProps {
  initialMode?: 'signin' | 'signup';
  onBack: () => void;
  onNavigate: (page: PublicPage) => void;
}

export function AuthView({ initialMode = 'signin', onBack, onNavigate }: AuthViewProps) {
  const {
    user,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendResetEmail,
    resendVerification,
    refreshVerification,
    signOut,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // If signed in with email/password but email is not verified yet, show clean verification gate
  if (user && !user.emailVerified) {
    return (
      <div className="min-h-screen bg-[#F8F8FA] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-[#E6E7EE] rounded-2xl p-8">
          <div className="mb-6">
            <Logo size="md" />
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#F2EFFF] text-[#5B3FF6] flex items-center justify-center mb-4">
            <MailCheck className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold text-[#14161D] mb-2">Verify your email to continue</h1>
          <p className="text-sm text-[#525766] leading-relaxed mb-5">
            We sent a verification link to <strong>{user.email}</strong>. Please confirm your email address before
            opening your workspace and saving your projects and time entries.
          </p>

          {error && (
            <p className="text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5 mb-4">
              {error}
            </p>
          )}
          {notice && (
            <p className="text-sm text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3.5 py-2.5 mb-4">
              {notice}
            </p>
          )}

          <div className="space-y-3">
            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setError('');
                setNotice('');
                setSubmitting(true);
                try {
                  const verified = await refreshVerification();
                  if (!verified) {
                    setNotice('Not verified yet. Open the link from your inbox, then click again.');
                  }
                } catch (err) {
                  setError(getFriendlyAuthError(err));
                } finally {
                  setSubmitting(false);
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${submitting ? 'animate-spin' : ''}`} />
              I&apos;ve verified — open workspace
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setError('');
                setNotice('');
                try {
                  await resendVerification();
                  setNotice('Verification email sent again. Check your inbox and spam folder.');
                } catch (err) {
                  setError(getFriendlyAuthError(err));
                }
              }}
              className="w-full py-2.5 px-4 text-sm font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors cursor-pointer"
            >
              Resend verification email
            </button>

            <button
              type="button"
              onClick={() => void signOut()}
              className="w-full py-2 text-xs font-medium text-[#6E7485] hover:text-[#14161D] transition-colors cursor-pointer"
            >
              Sign out and use another account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleGoogle = async () => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else if (mode === 'signup') {
        await signUpWithEmail(name, email, password);
        setNotice('Account created. Check your inbox for the verification link.');
      } else {
        await sendResetEmail(email);
        setNotice('Password reset instructions sent if an account exists for that email.');
      }
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F8FA] flex flex-col justify-between p-6">
      <div className="max-w-md w-full mx-auto pt-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-[#525766] hover:text-[#14161D] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to taskora.in
        </button>
      </div>

      <main className="w-full max-w-md mx-auto my-8 bg-white border border-[#E6E7EE] rounded-2xl p-8">
        <div className="mb-6">
          <Logo size="md" />
        </div>

        {mode !== 'reset' && (
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F2F2F6] rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setError('');
                setNotice('');
                setMode('signin');
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'signin'
                  ? 'bg-white text-[#14161D] shadow-sm'
                  : 'text-[#525766] hover:text-[#14161D]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                setNotice('');
                setMode('signup');
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white text-[#14161D] shadow-sm'
                  : 'text-[#525766] hover:text-[#14161D]'
              }`}
            >
              Sign up
            </button>
          </div>
        )}

        <h1 className="text-2xl font-bold tracking-tight text-[#14161D] mb-1.5">
          {mode === 'signin'
            ? 'Sign in to Taskora'
            : mode === 'signup'
              ? 'Create your workspace'
              : 'Reset your password'}
        </h1>
        <p className="text-sm text-[#525766] mb-6">
          {mode === 'signin'
            ? 'Pick up your active timer, projects, and Focus Debt ledger.'
            : mode === 'signup'
              ? 'Get started with INR billing defaults and private cloud sync.'
              : 'Enter the email address linked to your Taskora account.'}
        </p>

        {mode !== 'reset' && (
          <>
            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogle}
              className="w-full inline-flex items-center justify-center gap-3 py-2.5 px-4 text-sm font-medium text-[#14161D] bg-white border border-[#D4D6E0] rounded-lg hover:bg-[#F8F8FA] transition-colors disabled:opacity-60 cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6.01-2.19-7-5.14H1.01v3.14C3.05 21.2 7.21 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5 14.03a7.17 7.17 0 0 1 0-4.06V6.83H1.01a11.99 11.99 0 0 0 0 10.34L5 14.03z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.83c1.8 0 3.41.62 4.68 1.83l3.5-3.5C18.07 1.19 15.29 0 12 0 7.21 0 3.05 2.8 1.01 6.83L5 9.97c.99-2.95 3.75-5.14 7-5.14z"
                />
              </svg>
              Continue with Google
            </button>

            <div className="flex items-center gap-3 my-5">
              <div className="h-px flex-1 bg-[#E6E7EE]" />
              <span className="text-xs text-[#6E7485]">or use email</span>
              <div className="h-px flex-1 bg-[#E6E7EE]" />
            </div>
          </>
        )}

        {error && (
          <p className="text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5 mb-4 leading-relaxed">
            {error}
          </p>
        )}
        {notice && (
          <p className="text-sm text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3.5 py-2.5 mb-4 leading-relaxed">
            {notice}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-[#525766] mb-1.5">
                Full name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Mehta"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#525766] mb-1.5">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="auth-password" className="block text-xs font-medium text-[#525766]">
                  Password
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setNotice('');
                      setMode('reset');
                    }}
                    className="text-xs text-[#5B3FF6] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#14161D] hover:bg-[#262936] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting
              ? 'Please wait…'
              : mode === 'signin'
                ? 'Sign in'
                : mode === 'signup'
                  ? 'Create account'
                  : 'Send reset link'}
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-[#525766]">
          {mode === 'signin' ? (
            <>
              New to Taskora?{' '}
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setNotice('');
                  setMode('signup');
                }}
                className="font-medium text-[#5B3FF6] hover:underline cursor-pointer"
              >
                Create free account
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setNotice('');
                  setMode('signin');
                }}
                className="font-medium text-[#5B3FF6] hover:underline cursor-pointer"
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </main>

      <footer className="max-w-md w-full mx-auto pb-2 text-center text-[11px] text-[#6E7485]">
        By continuing, you agree to our{' '}
        <button type="button" onClick={() => onNavigate('terms')} className="underline hover:text-[#14161D] cursor-pointer">
          Terms
        </button>{' '}
        and{' '}
        <button type="button" onClick={() => onNavigate('privacy')} className="underline hover:text-[#14161D] cursor-pointer">
          Privacy Policy
        </button>
        .
      </footer>
    </div>
  );
}
