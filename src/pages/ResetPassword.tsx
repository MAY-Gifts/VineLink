import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/common/Logo';
import { validatePasswordCredentials } from '../utils/auth';

export const ResetPassword: React.FC = () => {
  const {
    user,
    session,
    recoverySession,
    isPasswordRecovery,
    authUrlError,
    clearAuthUrlError,
    loading,
    completeCredentialSetup,
    cancelPasswordRecovery,
  } = useAuth();
  const navigate = useNavigate();

  const activeRecoverySession = recoverySession || session;
  const email =
    activeRecoverySession?.user?.email ||
    user?.email ||
    '';

  const initialName =
    user?.fullName ||
    (activeRecoverySession?.user?.user_metadata?.full_name as string | undefined) ||
    '';

  const [fullName, setFullName] = useState(initialName);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');
  const [completed, setCompleted] = useState(false);
  const [canEnterDashboard, setCanEnterDashboard] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (initialName && !fullName) {
      setFullName(initialName);
    }
  }, [initialName, fullName]);

  const validation = validatePasswordCredentials(password, confirmPassword);
  const hasActiveSession = Boolean(activeRecoverySession);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNoticeMsg('');
    clearAuthUrlError();

    if (!validation.valid) {
      setErrorMsg(validation.error || 'Please choose a valid password.');
      return;
    }

    setIsSubmitting(true);
    const result = await completeCredentialSetup({
      password,
      fullName: fullName.trim() || undefined,
    });
    setIsSubmitting(false);

    if (result.error) {
      setErrorMsg(result.error);
      return;
    }

    setCompleted(true);
    setCanEnterDashboard(result.canAccessDashboard);
    if (result.notice) {
      setNoticeMsg(result.notice);
    }

    if (result.canAccessDashboard) {
      setTimeout(() => {
        navigate('/app', { replace: true });
      }, 900);
    }
  };

  const handleReturnToLogin = async () => {
    await cancelPasswordRecovery();
    navigate('/login');
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-[#F8F5EB] font-sans selection:bg-[#3F5135] selection:text-white">
      {/* Left Institutional Panel */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-[#3F5135] text-white relative overflow-hidden border-r border-[#536B43]">
        <div className="relative z-10">
          <Link to="/">
            <Logo variant="light" size="md" />
          </Link>
        </div>

        <div className="relative z-10 max-w-lg space-y-6 my-auto">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#DCE4D3]/80">
            Administrator Credential Setup
          </p>
          <h2 className="text-4xl font-extrabold tracking-tight leading-tight text-white">
            Choose your dashboard credentials.
          </h2>
          <p className="text-[#DCE4D3] text-base leading-relaxed">
            Set a strong personal password and confirm your administrator display name to access the RCCG True Vine Assembly workspace.
          </p>

          <div className="space-y-3 pt-4">
            {[
              'At least 8 characters with letters and numbers',
              'Verified directly with your church administrator account',
              'Immediate entry to the VineLink administration dashboard',
            ].map((item, idx) => (
              <div key={idx} className="flex items-center gap-3 text-sm text-[#DCE4D3]">
                <ShieldCheck className="w-4 h-4 text-[#DCE4D3] shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 text-xs text-[#DCE4D3]/75">
          VineLink — RCCG True Vine Assembly · © {new Date().getFullYear()}
        </div>
      </div>

      {/* Right Credential Form Panel */}
      <div className="flex flex-col justify-center items-center p-6 sm:p-12 bg-[#FFFDF6]">
        <div className="w-full max-w-md space-y-7">
          <div className="lg:hidden mb-4">
            <Link to="/">
              <Logo variant="dark" size="md" />
            </Link>
          </div>

          <div className="space-y-2">
            <h1 className="text-3xl font-bold text-[#292D25] tracking-tight">
              Set Dashboard Credentials
            </h1>
            <p className="text-sm text-[#74796D]">
              Choose your password and confirm your administrator details to access the dashboard.
            </p>
          </div>

          {(errorMsg || authUrlError) && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <span>{errorMsg || authUrlError}</span>
            </div>
          )}

          {loading ? (
            <div className="p-8 rounded-2xl border border-[#E9E2D0] bg-[#F8F5EB] text-center space-y-3">
              <div className="w-8 h-8 border-4 border-[#3F5135] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm font-medium text-[#74796D]">
                Verifying your recovery link...
              </p>
            </div>
          ) : completed ? (
            <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-4 text-center">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-emerald-900">
                Credentials Saved
              </h2>
              <p className="text-sm text-emerald-800 leading-relaxed">
                {noticeMsg ||
                  'Your new dashboard password is active. Opening the VineLink workspace...'}
              </p>
              <div className="pt-2 flex flex-col gap-2">
                {canEnterDashboard ? (
                  <Link
                    to="/app"
                    className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm transition-colors"
                  >
                    Open VineLink Dashboard <ArrowRight className="w-4 h-4" />
                  </Link>
                ) : (
                  <Link
                    to="/login"
                    className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm transition-colors"
                  >
                    Proceed to Sign In <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
              </div>
            </div>
          ) : !hasActiveSession && !isPasswordRecovery ? (
            <div className="p-6 rounded-2xl border border-[#E9E2D0] bg-[#F8F5EB] space-y-4">
              <div className="w-11 h-11 rounded-xl bg-[#DCE4D3] text-[#3F5135] flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-[#292D25]">
                  Recovery Session Required
                </h2>
                <p className="text-sm text-[#74796D] leading-relaxed">
                  Please open the recovery link sent to your email address, or request a fresh password reset link below.
                </p>
              </div>
              <div className="flex flex-col gap-2.5 pt-1">
                <Link
                  to="/forgot-password"
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm transition-colors"
                >
                  Request New Reset Link
                </Link>
                <button
                  type="button"
                  onClick={handleReturnToLogin}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] hover:bg-[#F8F5EB] text-[#292D25] font-medium text-sm transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" /> Back to Sign In
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {email && (
                <div>
                  <label htmlFor="recovery-email" className="block text-sm font-semibold text-[#292D25] mb-1.5">
                    Administrator Email
                  </label>
                  <input
                    id="recovery-email"
                    type="email"
                    value={email}
                    readOnly
                    className="w-full px-4 py-3 rounded-xl border border-[#E9E2D0] bg-[#E9E2D0]/45 text-sm font-medium text-[#74796D] cursor-not-allowed"
                  />
                </div>
              )}

              <div>
                <label htmlFor="recovery-fullname" className="block text-sm font-semibold text-[#292D25] mb-1.5">
                  Display Name
                </label>
                <input
                  id="recovery-fullname"
                  type="text"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="Pastor / Administrator Name"
                  className="w-full px-4 py-3 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] focus:ring-2 focus:ring-[#3F5135]/20 outline-none transition-all text-sm font-medium text-[#292D25]"
                />
              </div>

              <div>
                <label htmlFor="new-password" className="block text-sm font-semibold text-[#292D25] mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Choose a strong password"
                    className="w-full px-4 py-3 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] focus:ring-2 focus:ring-[#3F5135]/20 outline-none transition-all text-sm font-medium text-[#292D25] pr-12"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide new password' : 'Show new password'}
                    onClick={() => setShowPassword(prev => !prev)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#74796D] hover:text-[#292D25]"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="confirm-password" className="block text-sm font-semibold text-[#292D25] mb-1.5">
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    id="confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full px-4 py-3 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] focus:ring-2 focus:ring-[#3F5135]/20 outline-none transition-all text-sm font-medium text-[#292D25] pr-12"
                  />
                  <button
                    type="button"
                    aria-label={showConfirm ? 'Hide confirmation password' : 'Show confirmation password'}
                    onClick={() => setShowConfirm(prev => !prev)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#74796D] hover:text-[#292D25]"
                  >
                    {showConfirm ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {/* Password requirements checklist */}
              <div className="p-3.5 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0] space-y-1.5 text-xs">
                <p className={validation.checks.minLength ? 'text-emerald-700 font-semibold' : 'text-[#74796D]'}>
                  {validation.checks.minLength ? '✓' : '•'} At least 8 characters
                </p>
                <p className={validation.checks.hasLetter && validation.checks.hasNumber ? 'text-emerald-700 font-semibold' : 'text-[#74796D]'}>
                  {validation.checks.hasLetter && validation.checks.hasNumber ? '✓' : '•'} Contains both letters and numbers
                </p>
                <p className={validation.checks.matches ? 'text-emerald-700 font-semibold' : 'text-[#74796D]'}>
                  {validation.checks.matches ? '✓' : '•'} Passwords match
                </p>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 py-4 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-50"
              >
                {isSubmitting ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    Save Credentials &amp; Open Dashboard <ArrowRight className="w-4 h-4 text-[#DCE4D3]" />
                  </>
                )}
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={handleReturnToLogin}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#74796D] hover:text-[#292D25]"
                >
                  <ArrowLeft className="w-4 h-4" /> Cancel &amp; Return to Sign In
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
