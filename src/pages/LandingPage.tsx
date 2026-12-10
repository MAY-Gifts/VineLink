import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Send,
  BarChart3,
  Users,
  ShieldCheck,
  CalendarDays,
  FileSpreadsheet,
  FolderKanban,
  ClipboardCheck
} from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { useAuth } from '../context/AuthContext';

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const scrollToCapabilities = () => {
    const el = document.getElementById('capabilities');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F8F5EB] text-[#292D25] flex flex-col font-sans selection:bg-[#3F5135] selection:text-white">
      <Navbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-20 pb-28 lg:pt-32 lg:pb-36">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat filter blur-[1px] scale-105 pointer-events-none opacity-45"
          style={{ backgroundImage: `url('/src/assets/images/workspace_hero_bg_1796892439564.jpg')` }}
        ></div>

        <div className="absolute inset-0 bg-gradient-to-r from-[#FFFDF6]/96 via-[#F8F5EB]/92 to-[#DCE4D3]/55 backdrop-blur-[2px] pointer-events-none"></div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-7 text-left">
              <p className="text-xs font-semibold tracking-widest uppercase text-[#536B43]">
                RCCG True Vine Assembly · Internal Communications Platform
              </p>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08] text-[#292D25] text-balance">
                Church communication,{' '}
                <span className="text-[#3F5135]">thoughtfully connected.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#74796D] font-normal leading-relaxed max-w-2xl">
                VineLink is the private digital workspace for RCCG True Vine Assembly administrators to maintain the church directory, coordinate programmes and services, and keep members informed through dependable SMS announcements.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-2">
                <button
                  onClick={() => navigate(user ? '/app' : '/login')}
                  className="inline-flex items-center justify-center gap-3 px-7 py-4 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm shadow-sm transition-colors whitespace-nowrap"
                >
                  {user ? 'Open VineLink Workspace' : 'Administrator Sign In'}{' '}
                  <ArrowRight className="w-4 h-4 text-[#DCE4D3]" />
                </button>
                <button
                  onClick={scrollToCapabilities}
                  className="inline-flex items-center justify-center gap-2 px-7 py-4 rounded-xl bg-[#FFFDF6] hover:bg-[#E9E2D0]/70 text-[#292D25] font-semibold text-sm border border-[#E9E2D0] transition-colors whitespace-nowrap"
                >
                  Explore Capabilities
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#74796D] font-medium">
                <span>Central Church Directory</span>
                <span aria-hidden="true">·</span>
                <span>Programmes &amp; Events</span>
                <span aria-hidden="true">·</span>
                <span>Controlled SMS Announcements</span>
              </div>
            </div>

            {/* Right Column: Institutional Workspace Overview */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-[#292D25] text-white shadow-xl overflow-hidden p-6 sm:p-7 space-y-5 border border-[#3F5135]/60">
                <div className="flex items-center justify-between pb-4 border-b border-[#3F5135]">
                  <span className="text-xs font-semibold text-[#DCE4D3] tracking-wide">
                    VineLink Workspace Overview
                  </span>
                  <span className="text-[11px] text-[#879779] font-mono">Private Portal</span>
                </div>

                <div className="space-y-3.5">
                  <div className="p-4 rounded-xl bg-[#3F5135]/40 border border-[#536B43]/50 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-[#DCE4D3]/75 font-medium">Directory &amp; Ministries</p>
                      <p className="text-base font-bold text-white mt-0.5">One Central Church Roster</p>
                    </div>
                    <div className="w-10 h-10 rounded-lg bg-[#536B43] text-[#DCE4D3] flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3.5">
                    <div className="p-4 rounded-xl bg-[#3F5135]/20 border border-[#3F5135]/50">
                      <p className="text-xs text-[#DCE4D3]/75">Coordination</p>
                      <p className="text-sm font-bold text-white mt-1">Programmes &amp; Calendar</p>
                    </div>
                    <div className="p-4 rounded-xl bg-[#3F5135]/20 border border-[#3F5135]/50">
                      <p className="text-xs text-[#DCE4D3]/75">Outreach</p>
                      <p className="text-sm font-bold text-white mt-1">Verified SMS Dispatch</p>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-[#1e221b] border border-[#3F5135] space-y-1">
                    <p className="text-xs font-medium text-[#DCE4D3]">
                      Accountable Delivery Reporting
                    </p>
                    <p className="text-xs text-[#879779] leading-relaxed">
                      Every announcement records provider references, recipient statuses, and audit history for church leadership.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Pillars */}
      <section id="overview" className="py-24 bg-[#FFFDF6] text-[#292D25] border-t border-[#E9E2D0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center space-y-4 mb-16">
            <h2 className="text-xs font-bold text-[#536B43] uppercase tracking-widest">
              Designed for RCCG True Vine Assembly
            </h2>
            <h3 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#292D25]">
              Clear stewardship of church communication.
            </h3>
            <p className="text-base sm:text-lg text-[#74796D] leading-relaxed">
              VineLink brings member records, departmental coordination, service schedules, and SMS announcements into one calm, dependable workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-8 rounded-2xl bg-[#F8F5EB] border border-[#E9E2D0] space-y-4">
              <div className="w-11 h-11 rounded-xl bg-[#3F5135] text-[#DCE4D3] flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <h4 className="text-xl font-bold text-[#292D25]">Central Church Directory</h4>
              <p className="text-sm text-[#74796D] leading-relaxed">
                Keep member phone numbers, departments, membership categories, and SMS communication preferences organised in one protected register.
              </p>
            </div>

            <div className="p-8 rounded-2xl bg-[#F8F5EB] border border-[#E9E2D0] space-y-4">
              <div className="w-11 h-11 rounded-xl bg-[#3F5135] text-[#DCE4D3] flex items-center justify-center">
                <CalendarDays className="w-5 h-5" />
              </div>
              <h4 className="text-xl font-bold text-[#292D25]">Programmes &amp; Announcements</h4>
              <p className="text-sm text-[#74796D] leading-relaxed">
                Plan Sunday services, midweek fellowships, and special conferences, then prepare targeted SMS announcements directly from each programme.
              </p>
            </div>

            <div className="p-8 rounded-2xl bg-[#F8F5EB] border border-[#E9E2D0] space-y-4">
              <div className="w-11 h-11 rounded-xl bg-[#3F5135] text-[#DCE4D3] flex items-center justify-center">
                <BarChart3 className="w-5 h-5" />
              </div>
              <h4 className="text-xl font-bold text-[#292D25]">Verified Delivery Tracking</h4>
              <p className="text-sm text-[#74796D] leading-relaxed">
                Track submitted, accepted, delivered, failed, and pending messages accurately per campaign and per recipient without guesswork.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section id="capabilities" className="py-24 bg-[#F8F5EB] text-[#292D25] border-t border-[#E9E2D0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center space-y-4 mb-16">
            <h2 className="text-xs font-bold text-[#536B43] uppercase tracking-widest">Capabilities</h2>
            <h3 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#292D25]">
              Built around church administrative workflows
            </h3>
            <p className="text-base sm:text-lg text-[#74796D]">
              Practical tools crafted specifically for ministry communication teams.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              {
                icon: FileSpreadsheet,
                title: 'Guided CSV Directory Import',
                description: 'Preview spreadsheets, map fields, validate numbers, and catch duplicates before saving contacts.'
              },
              {
                icon: FolderKanban,
                title: 'Department Organisation',
                description: 'Organise Choir, Ushering, Media Team, Protocol, Youth, Workers, and custom ministry groups cleanly.'
              },
              {
                icon: CalendarDays,
                title: 'Programme Calendar & List',
                description: 'Coordinate upcoming services and events with department ownership, times, venues, and announcement prep.'
              },
              {
                icon: Send,
                title: 'Controlled SMS Composition',
                description: 'Detect GSM-7 or Unicode segments, verify recipient preferences, and confirm before dispatching.'
              },
              {
                icon: ClipboardCheck,
                title: 'Campaign Accountability',
                description: 'Distinguish provider acceptance from actual delivery reports with per-recipient status records.'
              },
              {
                icon: ShieldCheck,
                title: 'Private Role Governance',
                description: 'Administrator-only authentication, Super Admin role controls, and detailed activity audit logs.'
              }
            ].map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <div key={idx} className="p-8 rounded-2xl bg-[#FFFDF6] border border-[#E9E2D0] space-y-4">
                  <div className="w-12 h-12 rounded-xl bg-[#3F5135] text-[#DCE4D3] flex items-center justify-center">
                    <Icon className="w-6 h-6" />
                  </div>
                  <h4 className="text-lg font-bold text-[#292D25]">{feat.title}</h4>
                  <p className="text-sm text-[#74796D] leading-relaxed">{feat.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="py-24 bg-[#FFFDF6] text-[#292D25] border-t border-[#E9E2D0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center space-y-4 mb-16">
            <h2 className="text-xs font-bold text-[#536B43] uppercase tracking-widest">Workflow</h2>
            <h3 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#292D25]">
              From programme planning to member delivery.
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            {[
              { step: '01', title: 'Organise', desc: 'Maintain the church directory and ministry departments in one location.' },
              { step: '02', title: 'Schedule', desc: 'Record church services and special programmes with dates and venues.' },
              { step: '03', title: 'Prepare & Confirm', desc: 'Draft the SMS announcement, review eligible recipients, and confirm dispatch.' },
              { step: '04', title: 'Monitor', desc: 'Inspect delivery outcomes and maintain full communication records.' }
            ].map((item, idx) => (
              <div key={idx} className="p-8 rounded-2xl bg-[#F8F5EB] border border-[#E9E2D0] space-y-3">
                <span className="text-3xl font-extrabold text-[#879779]/60 font-mono block">{item.step}</span>
                <h4 className="text-lg font-bold text-[#292D25]">{item.title}</h4>
                <p className="text-sm text-[#74796D] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Governance & Access */}
      <section id="stewardship" className="py-24 bg-[#3F5135] text-white text-center border-t border-[#536B43]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#DCE4D3]/80">
            Authorised Church Administration
          </p>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-balance">
            Private access for RCCG True Vine Assembly leadership.
          </h2>
          <p className="text-[#DCE4D3] text-base leading-relaxed">
            Member contact records are protected by administrator-only access controls and database security policies. Public registration is disabled.
          </p>
          <div className="pt-2">
            <button
              onClick={() => navigate(user ? '/app' : '/login')}
              className="inline-flex items-center gap-3 px-8 py-4 rounded-xl bg-[#FFFDF6] hover:bg-[#F8F5EB] text-[#292D25] font-semibold text-sm shadow-lg transition-colors"
            >
              {user ? 'Go to Workspace' : 'Administrator Sign In'}{' '}
              <ArrowRight className="w-4 h-4 text-[#3F5135]" />
            </button>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
};
