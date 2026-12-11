import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/common/Logo';

export const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { signIn, authUrlError, clearAuthUrlError } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    clearAuthUrlError();

    if (!email || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }

    setIsSubmitting(true);
    const { error } = await signIn(email, password);
    setIsSubmitting(false);

    if (error) {
      setErrorMsg(error);
    } else {
      setSuccessMsg('Signed in successfully. Opening VineLink workspace...');
      setTimeout(() => {
        navigate('/app');
      }, 600);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-[#F8F5EB] font-sans selection:bg-[#3F5135] selection:text-white">
      {/* Left Panel — Olive Green Institutional Identity */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-[#3F5135] text-white relative overflow-hidden border-r border-[#536B43]">
        <div className="relative z-10">
          <Link to="/">
            <Logo variant="light" size="md" />
          </Link>
        </div>

        <div className="relative z-10 max-w-lg space-y-6 my-auto">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#DCE4D3]/80">
            Authorised Church Administration
          </p>
          <h2 className="text-4xl font-extrabold tracking-tight leading-tight text-white">
            Church communication, thoughtfully connected.
          </h2>
          <p className="text-[#DCE4D3] text-base leading-relaxed">
            Sign in to manage the RCCG True Vine Assembly directory, coordinate services and programmes, and send member SMS announcements.
          </p>

          <div className="space-y-3.5 pt-4">
            {[
              'Centralised church directory and department groups',
              'Programme planning with announcement preparation',
              'Controlled SMS composition and confirmation safeguards',
              'Accountable delivery tracking and audit history'
            ].map((feature, idx) => (
              <div key={idx} className="flex items-center gap-3 text-sm text-[#DCE4D3]">
                <CheckCircle2 className="w-4 h-4 text-[#DCE4D3] shrink-0" />
                <span>{feature}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 text-xs text-[#DCE4D3]/75">
          VineLink — RCCG True Vine Assembly · © {new Date().getFullYear()}
        </div>
      </div>

      {/* Right Panel — Cream Authentication Form */}
      <div className="flex flex-col justify-center items-center p-6 sm:p-12 bg-[#FFFDF6]">
        <div className="w-full max-w-md space-y-8">
          <div className="lg:hidden mb-6">
            <Link to="/">
              <Logo variant="dark" size="md" />
            </Link>
          </div>

          <div className="space-y-2">
            <h1 className="text-3xl font-bold text-[#292D25] tracking-tight">Administrator Sign In</h1>
            <p className="text-sm text-[#74796D]">
              Enter your authorised administrator credentials to access VineLink.
            </p>
          </div>

          {(errorMsg || authUrlError) && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <span>{errorMsg || authUrlError}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-6">
            <div>
              <label htmlFor="login-email" className="block text-sm font-semibold text-[#292D25] mb-2">
                Administrator Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="administrator@truevineassembly.org"
                className="w-full px-4 py-3.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] focus:ring-2 focus:ring-[#3F5135]/20 outline-none transition-all text-sm font-medium text-[#292D25]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="login-password" className="block text-sm font-semibold text-[#292D25]">
                  Password
                </label>
                <Link to="/forgot-password" className="text-xs font-semibold text-[#3F5135] hover:text-[#536B43]">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-3.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] focus:ring-2 focus:ring-[#3F5135]/20 outline-none transition-all text-sm font-medium text-[#292D25] pr-12"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[#74796D] hover:text-[#292D25]"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-50"
            >
              {isSubmitting ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <>Sign In to VineLink <ArrowRight className="w-4 h-4 text-[#DCE4D3]" /></>
              )}
            </button>
          </form>

          <div className="pt-5 border-t border-[#E9E2D0] text-center">
            <p className="text-xs text-[#74796D] leading-relaxed">
              Access is restricted to authorised RCCG True Vine Assembly administrators. Contact your Super Administrator for account provisioning.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
