import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/common/Logo';

export const ForgotPassword: React.FC = () => {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { resetPassword } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email) {
      setErrorMsg('Please enter your administrator email address.');
      return;
    }

    setIsSubmitting(true);
    const { error } = await resetPassword(email);
    setIsSubmitting(false);

    if (error) {
      setErrorMsg(error);
    } else {
      setSubmitted(true);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-[#F8F5EB] font-sans selection:bg-[#3F5135] selection:text-white">
      <div className="hidden lg:flex flex-col justify-between p-12 bg-[#3F5135] text-white relative overflow-hidden border-r border-[#536B43]">
        <div className="relative z-10">
          <Link to="/">
            <Logo variant="light" size="md" />
          </Link>
        </div>

        <div className="relative z-10 max-w-lg space-y-6 my-auto">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#DCE4D3]/80">
            Account Recovery
          </p>
          <h2 className="text-4xl font-extrabold tracking-tight leading-tight text-white">
            Secure password reset.
          </h2>
          <p className="text-[#DCE4D3] text-base leading-relaxed">
            We will send recovery instructions to your registered administrator email address to restore access to VineLink.
          </p>
        </div>

        <div className="relative z-10 text-xs text-[#DCE4D3]/75">
          VineLink — RCCG True Vine Assembly · © {new Date().getFullYear()}
        </div>
      </div>

      <div className="flex flex-col justify-center items-center p-6 sm:p-12 bg-[#FFFDF6]">
        <div className="w-full max-w-md space-y-8">
          <div className="lg:hidden mb-6">
            <Link to="/">
              <Logo variant="dark" size="md" />
            </Link>
          </div>

          <div className="space-y-2">
            <h1 className="text-3xl font-bold text-[#292D25] tracking-tight">Reset password</h1>
            <p className="text-sm text-[#74796D]">
              Enter your administrator email and we will send a recovery link so you can choose new dashboard credentials.
            </p>
          </div>

          {errorMsg && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {submitted ? (
            <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-4 text-center">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-emerald-900">Check your email</h2>
              <p className="text-sm text-emerald-800 leading-relaxed">
                A recovery link has been sent to <strong className="font-semibold">{email}</strong>. Open the link to choose your new password and access the dashboard.
              </p>
              <div className="pt-2">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#3F5135] hover:text-[#536B43]"
                >
                  <ArrowLeft className="w-4 h-4" /> Back to Sign In
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label htmlFor="reset-email" className="block text-sm font-semibold text-[#292D25] mb-2">
                  Administrator Email
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="administrator@truevineassembly.org"
                  className="w-full px-4 py-3.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] focus:ring-2 focus:ring-[#3F5135]/20 outline-none transition-all text-sm font-medium text-[#292D25]"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 py-4 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-50"
              >
                {isSubmitting ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  'Send Reset Instructions'
                )}
              </button>

              <div className="text-center pt-2">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#74796D] hover:text-[#292D25]"
                >
                  <ArrowLeft className="w-4 h-4" /> Back to Sign In
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
