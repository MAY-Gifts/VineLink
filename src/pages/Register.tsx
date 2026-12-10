import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, ArrowLeft } from 'lucide-react';
import { Logo } from '../components/common/Logo';

export const Register: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#F8F5EB] flex flex-col items-center justify-center p-6 font-sans">
      <div className="w-full max-w-md bg-[#FFFDF6] border border-[#E9E2D0] rounded-2xl p-8 sm:p-10 space-y-6 shadow-sm">
        <Link to="/" className="inline-block">
          <Logo variant="dark" size="md" />
        </Link>

        <div className="space-y-3 pt-2">
          <div className="w-11 h-11 rounded-xl bg-[#DCE4D3]/60 text-[#3F5135] flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-[#292D25] tracking-tight">
            Authorised Access Only
          </h1>
          <p className="text-sm text-[#74796D] leading-relaxed">
            VineLink is a private church communications and administration platform for RCCG True Vine Assembly. Public self-registration is disabled.
          </p>
          <p className="text-sm text-[#74796D] leading-relaxed">
            To request administrator access, please contact the church office or a Super Administrator to provision your account.
          </p>
        </div>

        <div className="pt-2 flex flex-col gap-3">
          <Link
            to="/login"
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm transition-colors"
          >
            Go to Administrator Sign In
          </Link>
          <Link
            to="/"
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl border border-[#E9E2D0] text-[#292D25] hover:bg-[#F8F5EB] font-medium text-sm transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Return to Home
          </Link>
        </div>
      </div>
    </div>
  );
};
