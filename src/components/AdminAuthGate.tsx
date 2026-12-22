import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { AdminUser } from '../types.ts';
import { apiRequest, setCsrfToken } from '../lib/api.ts';

interface AdminAuthGateProps {
  setupRequired: boolean;
  envManaged: boolean;
  onAuthenticated: (admin: AdminUser, csrfToken: string) => void;
  onBackToStore: () => void;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  setupRequired,
  envManaged,
  onAuthenticated,
  onBackToStore,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (setupRequired) {
      if (password.length < 10) {
        setError('Please choose a password of at least 10 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = setupRequired ? '/api/admin/auth/setup' : '/api/admin/auth/login';
      const payload = setupRequired ? { name, email, password } : { email, password };
      const data = await apiRequest<{ admin: AdminUser; csrfToken: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setCsrfToken(data.csrfToken);
      onAuthenticated(data.admin, data.csrfToken);
    } catch (err: any) {
      setError(err?.message || 'Unable to authenticate.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0D0F] text-[#FAF9F6] flex flex-col lg:flex-row">
      {/* Left luxury editorial image column */}
      <div className="relative hidden lg:flex lg:w-1/2 overflow-hidden bg-[#141418]">
        <img
          src="/src/assets/images/hero_luxury_fashion_1797951162625.jpg"
          alt="NJ STORE flagship boutique"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-65"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D0F] via-[#0D0D0F]/55 to-[#0D0D0F]/25" />
        <div className="relative z-10 flex flex-col justify-between p-12 w-full">
          <div className="flex items-center justify-between">
            <span className="font-serif text-2xl tracking-[0.22em] text-[#FAF9F6]">
              NJ STORE
            </span>
          </div>
          <div className="max-w-md space-y-4">
            <p className="text-xs tracking-[0.18em] uppercase text-[#B8933F]">
              Executive Console
            </p>
            <h1 className="font-serif text-4xl font-semibold leading-tight text-[#FAF9F6] text-balance">
              Precision oversight for every garment, order, and client commission.
            </h1>
            <p className="text-sm leading-relaxed text-[#D1CEC7]">
              Manage real-time inventory, track sales in RWF, review bespoke tailoring requests, and export financial statements from one protected workspace.
            </p>
          </div>
          <div className="flex items-center gap-6 text-xs text-[#B5B0A6]">
            <span>Encrypted sessions</span>
            <span aria-hidden="true">·</span>
            <span>Role protected</span>
            <span aria-hidden="true">·</span>
            <span>SQLite ledger</span>
          </div>
        </div>
      </div>

      {/* Right auth form column */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 lg:p-16 bg-[#0D0D0F]">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-2 text-xs text-[#C7C3BA] hover:text-[#B8933F] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to storefront
          </button>
          <span className="lg:hidden font-serif text-xl tracking-[0.2em] text-[#FAF9F6]">
            NJ STORE
          </span>
        </div>

        <div className="w-full max-w-md mx-auto my-12">
          <div className="mb-8 space-y-2">
            <div className="inline-flex items-center gap-2 text-xs text-[#B8933F] mb-1">
              {setupRequired ? (
                <ShieldCheck className="w-4 h-4" strokeWidth={1.6} />
              ) : (
                <Lock className="w-4 h-4" strokeWidth={1.6} />
              )}
              <span>{setupRequired ? 'First-run administrator setup' : 'Protected administrator portal'}</span>
            </div>
            <h2 className="font-serif text-3xl font-semibold text-[#FAF9F6]">
              {setupRequired ? 'Claim Your Admin Account' : 'NJ Store Admin Panel'}
            </h2>
            <p className="text-sm text-[#ABA69C] leading-relaxed">
              {setupRequired
                ? 'No administrator password is configured yet. Create the primary owner credentials below to lock and unlock the dashboard.'
                : envManaged
                  ? 'Sign in using the administrator email and password configured in your server environment.'
                  : 'Sign in with your administrator credentials to access store operations and reports.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-6 border border-[#7F1D1D] bg-[#450A0A]/40 px-4 py-3 text-sm text-[#FCA5A5] rounded-md"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {setupRequired && (
              <div>
                <label htmlFor="admin-name" className="block text-xs text-[#C7C3BA] mb-1.5">
                  Full name
                </label>
                <input
                  id="admin-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nshuti Dhodieu"
                  autoComplete="name"
                  className="w-full bg-[#17171B] border border-[#2C2B33] focus:border-[#B8933F] focus:outline-none px-4 py-3 text-sm text-[#FAF9F6] placeholder-[#6F6B64] rounded-md transition-colors"
                />
              </div>
            )}

            <div>
              <label htmlFor="admin-email" className="block text-xs text-[#C7C3BA] mb-1.5">
                Administrator email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@njstore.rw"
                autoComplete="email"
                className="w-full bg-[#17171B] border border-[#2C2B33] focus:border-[#B8933F] focus:outline-none px-4 py-3 text-sm text-[#FAF9F6] placeholder-[#6F6B64] rounded-md transition-colors"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs text-[#C7C3BA] mb-1.5">
                Password {setupRequired && <span className="text-[#87827A]">(minimum 10 characters)</span>}
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={setupRequired ? 10 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter secure password"
                  autoComplete={setupRequired ? 'new-password' : 'current-password'}
                  className="w-full bg-[#17171B] border border-[#2C2B33] focus:border-[#B8933F] focus:outline-none px-4 py-3 pr-11 text-sm text-[#FAF9F6] placeholder-[#6F6B64] rounded-md transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E8980] hover:text-[#FAF9F6] transition-colors p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {setupRequired && (
              <div>
                <label htmlFor="admin-confirm" className="block text-xs text-[#C7C3BA] mb-1.5">
                  Confirm password
                </label>
                <input
                  id="admin-confirm"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={10}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat your password"
                  autoComplete="new-password"
                  className="w-full bg-[#17171B] border border-[#2C2B33] focus:border-[#B8933F] focus:outline-none px-4 py-3 text-sm text-[#FAF9F6] placeholder-[#6F6B64] rounded-md transition-colors"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#B8933F] hover:bg-[#C9A44F] disabled:opacity-60 text-[#0D0D0F] font-semibold text-sm py-3 px-6 rounded-md transition-colors"
            >
              {loading
                ? 'Verifying...'
                : setupRequired
                  ? 'Create Administrator Account'
                  : 'Sign In to Dashboard'}
            </button>
          </form>

          {setupRequired && (
            <p className="mt-6 text-xs text-[#8E8980] leading-relaxed">
              This setup screen locks permanently after the first administrator is saved. You can also manage credentials anytime using <span className="font-mono text-[#C7C3BA]">ADMIN_EMAIL</span> and <span className="font-mono text-[#C7C3BA]">ADMIN_PASSWORD</span> environment variables.
            </p>
          )}
        </div>

        <p className="text-xs text-[#78746C]">
          © {new Date().getFullYear()} NJ STORE · Huye–Butare
        </p>
      </div>
    </div>
  );
};
