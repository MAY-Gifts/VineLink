import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Logo } from '../common/Logo';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-[#292D25] text-[#DCE4D3] border-t border-[#3F5135]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
          <div className="md:col-span-1 space-y-4">
            <Link to="/">
              <Logo variant="light" size="md" />
            </Link>
            <p className="text-sm leading-relaxed text-[#DCE4D3]/80 pt-2">
              Church communication, thoughtfully connected. Built exclusively for RCCG True Vine Assembly administration and pastoral outreach.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">Platform</h3>
            <ul className="space-y-3 text-sm text-[#DCE4D3]/80">
              <li><a href="#overview" className="hover:text-white transition-colors">Overview</a></li>
              <li><a href="#capabilities" className="hover:text-white transition-colors">Capabilities</a></li>
              <li><a href="#workflow" className="hover:text-white transition-colors">Workflow</a></li>
              <li><a href="#stewardship" className="hover:text-white transition-colors">Governance</a></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">Modules</h3>
            <ul className="space-y-3 text-sm text-[#DCE4D3]/80">
              <li>Church Directory</li>
              <li>Departments &amp; Ministries</li>
              <li>Programmes &amp; Events</li>
              <li>SMS Announcements</li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">Administration</h3>
            <ul className="space-y-3 text-sm text-[#DCE4D3]/80">
              <li><Link to="/login" className="hover:text-white transition-colors">Administrator Sign In</Link></li>
              <li><Link to="/forgot-password" className="hover:text-white transition-colors">Reset Password</Link></li>
              <li className="flex items-center gap-1.5 text-[#879779] pt-1">
                <ShieldCheck className="w-4 h-4" /> Authorised Access Only
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-[#3F5135]/60 flex flex-col sm:flex-row items-center justify-between text-xs text-[#74796D]">
          <p>© {new Date().getFullYear()} RCCG True Vine Assembly — VineLink Platform.</p>
          <p className="mt-4 sm:mt-0">Private church communications and administration workspace.</p>
        </div>
      </div>
    </footer>
  );
};
