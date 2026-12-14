import React, { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Send,
  Megaphone,
  CalendarDays,
  BarChart3,
  Shield,
  LogOut,
  Menu,
  X,
  ChevronDown,
  Radio,
  Wallet as WalletIcon,
  Clock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { Logo } from '../common/Logo';

export const AppLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { user, isSuperAdmin, signOut } = useAuth();
  const { smsBalance, balanceCurrency } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!userDropdownOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userDropdownOpen]);

  const navigationItems = [
    { name: 'Overview', path: '/app', matchPaths: ['/app'], icon: LayoutDashboard },
    { name: 'Church Directory', path: '/app/contacts', matchPaths: ['/app/contacts', '/app/contact-groups'], icon: Users },
    { name: 'Messaging', path: '/app/send', matchPaths: ['/app/send'], icon: Send },
    { name: 'Scheduled Messages', path: '/app/scheduled', matchPaths: ['/app/scheduled'], icon: Clock },
    { name: 'Campaigns', path: '/app/campaigns', matchPaths: ['/app/campaigns'], icon: Megaphone },
    { name: 'Programmes & Events', path: '/app/programmes', matchPaths: ['/app/programmes'], icon: CalendarDays },
    { name: 'Reports', path: '/app/reports', matchPaths: ['/app/reports'], icon: BarChart3 },
    { name: 'Wallet', path: '/app/wallet', matchPaths: ['/app/wallet', '/app/transactions'], icon: WalletIcon },
    { name: 'Administration', path: '/app/administration', matchPaths: ['/app/administration', '/app/settings'], icon: Shield },
  ];

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const currentNav = navigationItems.find(item => item.matchPaths.includes(location.pathname));
  const pageTitle = currentNav ? currentNav.name : 'Overview';

  const roleLabel = isSuperAdmin ? 'Super Administrator' : 'Communications Admin';

  return (
    <div className="min-h-screen bg-[#F8F5EB] flex font-sans">
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-[#292D25]/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Sidebar - Deep Olive */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#3F5135] text-[#DCE4D3] flex flex-col border-r border-[#536B43] transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-20 px-5 flex items-center justify-between border-b border-[#536B43]/85">
          <Link to="/app" onClick={() => setSidebarOpen(false)}>
            <Logo variant="light" size="sm" />
          </Link>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-[#DCE4D3] hover:text-white p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto" aria-label="VineLink workspace navigation">
          {navigationItems.map(item => {
            const Icon = item.icon;
            const isActive = item.matchPaths.includes(location.pathname);
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors ${
                  isActive
                    ? 'bg-[#536B43] text-white font-semibold'
                    : 'text-[#DCE4D3]/85 hover:bg-[#536B43]/50 hover:text-white font-medium'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#DCE4D3]'}`} />
                <span className="truncate">{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* Provider Status Widget — Authorized Administrators */}
        {user && (
          <div className="p-4 mx-4 mb-4 rounded-xl bg-[#292D25]/60 border border-[#536B43]/60 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#DCE4D3]/80 uppercase tracking-wider flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-[#DCE4D3]" /> SMS Gateway
              </span>
              <span className="text-[11px] font-medium text-[#DCE4D3]">
                {smsBalance !== null ? 'Connected' : 'Configure'}
              </span>
            </div>
            <div className="tabular-nums">
              {smsBalance !== null ? (
                <span className="text-lg font-bold text-white tracking-tight">
                  {smsBalance.toLocaleString()}{' '}
                  <span className="text-xs font-normal text-[#DCE4D3]/75">{balanceCurrency || 'NGN'}</span>
                </span>
              ) : (
                <span className="text-xs font-medium text-[#DCE4D3]/80">
                  Balance unavailable
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/app/wallet"
                onClick={() => setSidebarOpen(false)}
                className="flex-1 text-center text-xs font-medium text-white bg-[#536B43]/70 hover:bg-[#536B43] py-1.5 rounded-lg border border-[#879779]/30 transition-colors"
              >
                Wallet &amp; Top Up
              </Link>
              <Link
                to="/app/administration"
                onClick={() => setSidebarOpen(false)}
                className="px-2.5 text-center text-xs font-medium text-[#DCE4D3] hover:text-white bg-[#536B43]/30 hover:bg-[#536B43]/60 py-1.5 rounded-lg border border-[#879779]/25 transition-colors"
                title="Gateway Settings"
                aria-label="Gateway Settings"
              >
                Settings
              </Link>
            </div>
          </div>
        )}

        {/* User footer */}
        <div className="p-4 border-t border-[#536B43] bg-[#3F5135] flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-full bg-[#FFFDF6] text-[#3F5135] font-bold flex items-center justify-center border border-[#E9E2D0] shrink-0">
              {user?.fullName?.charAt(0)?.toUpperCase() || 'A'}
            </div>
            <div className="truncate">
              <p className="text-sm font-semibold text-white truncate">{user?.fullName || 'Administrator'}</p>
              <p className="text-[11px] text-[#DCE4D3]/75 truncate">{roleLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign Out"
            title="Sign Out"
            className="text-[#DCE4D3] hover:text-red-300 p-2 rounded-lg hover:bg-[#536B43] transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-30 h-20 bg-[#FFFDF6]/95 backdrop-blur-md border-b border-[#E9E2D0] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-[#292D25] hover:text-[#3F5135] rounded-lg hover:bg-[#E9E2D0]/50"
            >
              <Menu className="w-6 h-6" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#74796D] mb-0.5 truncate">
                <span>VineLink · RCCG True Vine Assembly</span>
                <span aria-hidden="true">/</span>
                <span>{pageTitle}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#292D25] tracking-tight truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="relative shrink-0" ref={dropdownRef}>
            <button
              type="button"
              aria-expanded={userDropdownOpen}
              aria-haspopup="menu"
              onClick={() => setUserDropdownOpen(!userDropdownOpen)}
              className="flex items-center gap-3 p-1.5 pr-2.5 rounded-xl border border-[#E9E2D0] hover:bg-[#F8F5EB] transition-colors"
            >
              <div className="w-9 h-9 rounded-lg bg-[#3F5135] text-white font-bold flex items-center justify-center shrink-0">
                {user?.fullName?.charAt(0)?.toUpperCase() || 'A'}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-sm font-semibold text-[#292D25] leading-none">{user?.fullName || 'Administrator'}</p>
                <p className="text-xs text-[#74796D] mt-1">{roleLabel}</p>
              </div>
              <ChevronDown className="w-4 h-4 text-[#74796D] ml-1" />
            </button>

            {userDropdownOpen && (
              <div className="absolute right-0 mt-2 w-60 bg-[#FFFDF6] rounded-xl shadow-xl border border-[#E9E2D0] py-2 z-50">
                <div className="px-4 py-2 border-b border-[#E9E2D0]">
                  <p className="text-sm font-semibold text-[#292D25] truncate">{user?.fullName}</p>
                  <p className="text-xs text-[#74796D] truncate">{user?.email}</p>
                </div>
                <Link
                  to="/app/administration"
                  onClick={() => setUserDropdownOpen(false)}
                  className="block px-4 py-2.5 text-sm font-medium text-[#292D25] hover:bg-[#F8F5EB]"
                >
                  Administration &amp; Settings
                </Link>
                <div className="my-1 border-t border-[#E9E2D0]"></div>
                <button
                  type="button"
                  onClick={() => { setUserDropdownOpen(false); handleSignOut(); }}
                  className="w-full text-left px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 flex items-center gap-2"
                >
                  <LogOut className="w-4 h-4" /> Sign Out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
