import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, X, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Logo } from '../common/Logo';

export const Navbar: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-50 bg-[#FFFDF6]/95 backdrop-blur-md border-b border-[#E9E2D0]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-8">
        <Link to="/" className="shrink-0">
          <Logo size="md" />
        </Link>

        <nav className="hidden md:flex items-center gap-8">
          <a
            href="#overview"
            className="text-sm font-medium text-[#74796D] hover:text-[#3F5135] transition-colors whitespace-nowrap shrink-0"
          >
            Platform
          </a>
          <a
            href="#capabilities"
            className="text-sm font-medium text-[#74796D] hover:text-[#3F5135] transition-colors whitespace-nowrap shrink-0"
          >
            Capabilities
          </a>
          <a
            href="#workflow"
            className="text-sm font-medium text-[#74796D] hover:text-[#3F5135] transition-colors whitespace-nowrap shrink-0"
          >
            Workflow
          </a>
          <a
            href="#stewardship"
            className="text-sm font-medium text-[#74796D] hover:text-[#3F5135] transition-colors whitespace-nowrap shrink-0"
          >
            Governance
          </a>
        </nav>

        <div className="hidden md:flex items-center shrink-0">
          {user ? (
            <button
              onClick={() => navigate('/app')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3F5135] text-white font-medium text-sm hover:bg-[#536B43] transition-colors whitespace-nowrap shrink-0"
            >
              Open Workspace <ArrowRight className="w-4 h-4 text-[#DCE4D3]" />
            </button>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3F5135] text-white font-medium text-sm hover:bg-[#536B43] transition-colors whitespace-nowrap shrink-0"
            >
              Administrator Sign In <ArrowRight className="w-4 h-4 text-[#DCE4D3]" />
            </Link>
          )}
        </div>

        <button
          type="button"
          aria-label="Toggle navigation menu"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="md:hidden p-2.5 text-[#292D25] hover:text-[#3F5135] rounded-lg hover:bg-[#E9E2D0]/50 transition-colors"
        >
          {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden bg-[#FFFDF6] border-b border-[#E9E2D0] px-4 pt-2 pb-6 space-y-3 shadow-lg">
          <a
            href="#overview"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-lg text-base font-medium text-[#292D25] hover:bg-[#E9E2D0]/50"
          >
            Platform
          </a>
          <a
            href="#capabilities"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-lg text-base font-medium text-[#292D25] hover:bg-[#E9E2D0]/50"
          >
            Capabilities
          </a>
          <a
            href="#workflow"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-lg text-base font-medium text-[#292D25] hover:bg-[#E9E2D0]/50"
          >
            Workflow
          </a>
          <a
            href="#stewardship"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-lg text-base font-medium text-[#292D25] hover:bg-[#E9E2D0]/50"
          >
            Governance
          </a>
          <div className="pt-4 border-t border-[#E9E2D0]">
            {user ? (
              <button
                onClick={() => { setMobileMenuOpen(false); navigate('/app'); }}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#3F5135] text-white font-medium text-sm"
              >
                Open Workspace <ArrowRight className="w-4 h-4 text-[#DCE4D3]" />
              </button>
            ) : (
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#3F5135] text-white font-medium text-sm"
              >
                Administrator Sign In <ArrowRight className="w-4 h-4 text-[#DCE4D3]" />
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
