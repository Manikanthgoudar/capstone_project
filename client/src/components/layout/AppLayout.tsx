import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Radio, Send, ScrollText, BarChart3, Settings as SettingsIcon,
  Menu, X, ChevronRight, LogOut, CircleUserRound, ShieldCheck, BadgeCheck,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { SignalPulse } from '../ui/SignalPulse';
import { RealtimeMessages } from '../RealtimeMessages';

const NAV_ITEMS = [
  { to: '/app/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/app/context', label: 'Live Context', icon: Radio },
  { to: '/app/trust-gate', label: 'Context Trust Gate', icon: ShieldCheck },
  { to: '/app/compose', label: 'Compose', icon: Send },
  { to: '/app/assurance', label: 'Message Assurance', icon: BadgeCheck },
  { to: '/app/policies', label: 'Policies', icon: ScrollText },
  { to: '/app/tracking', label: 'Tracking', icon: BarChart3 },
  { to: '/app/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/app/settings', label: 'Settings', icon: SettingsIcon },
];

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#14b8a6" />
        <circle cx="9" cy="16" r="2.6" fill="white" />
        <circle cx="16" cy="16" r="2.6" fill="white" opacity="0.85" />
        <circle cx="23" cy="16" r="2.6" fill="white" opacity="0.7" />
        <path d="M9 16 Q12.5 11 16 16 Q19.5 21 23 16" stroke="white" strokeWidth="1.2" fill="none" opacity="0.4" />
      </svg>
      <div className="hidden lg:block">
        <div className="font-display font-bold text-slate-800 text-sm leading-tight">CAMD</div>
        <div className="text-[10px] text-slate-400 leading-tight">Adaptive Delivery</div>
      </div>
    </div>
  );
}

function Breadcrumbs() {
  const location = useNavigate();
  return null; // Breadcrumb rendered via PageHeader inside pages
}

export function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { user, clearAuth } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    clearAuth();
    navigate('/');
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="px-4 py-5 border-b border-slate-100">
        <Logo />
      </div>

      {/* Nav items */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setDrawerOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all
               ${isActive
                 ? 'bg-teal-50 text-teal-700 border border-teal-100'
                 : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700 border border-transparent'}
               focus:outline-none focus:ring-2 focus:ring-teal-400`
            }
            aria-label={label}
          >
            <Icon size={18} strokeWidth={2} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* User menu */}
      <div className="border-t border-slate-100 p-3">
        <div className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50 transition-colors">
          <div className="w-9 h-9 rounded-full bg-teal-100 flex items-center justify-center text-teal-700 font-semibold text-sm flex-shrink-0">
            {user?.name?.[0]?.toUpperCase() ?? <CircleUserRound size={18} />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium text-slate-700 truncate">{user?.name}</div>
            <div className="text-xs text-slate-400 truncate">{user?.email}</div>
          </div>
          <button
            onClick={handleLogout}
            aria-label="Sign out"
            className="p-2 rounded-lg text-slate-400 hover:text-coral-500 hover:bg-coral-50 transition-colors focus:outline-none focus:ring-2 focus:ring-coral-300"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-canvas overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-60 flex-shrink-0 bg-white border-r border-slate-100">
        <SidebarContent />
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-slate-900/30" onClick={() => setDrawerOpen(false)} />
          <aside className="relative w-64 bg-white h-full shadow-xl animate-fadeIn">
            <button
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 z-10"
            >
              <X size={20} />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile top bar */}
        <header className="md:hidden flex items-center gap-3 px-4 py-3 bg-white border-b border-slate-100 flex-shrink-0">
          <button
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            className="p-1.5 rounded-lg hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-400"
          >
            <Menu size={22} className="text-slate-600" />
          </button>
          <Logo />
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <Outlet />
          </div>
        </main>

        {/* Realtime message + acknowledgement notifications */}
        <RealtimeMessages />

        {/* Mobile bottom nav */}
        <nav
          className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-100 flex items-center justify-around py-2 pb-safe z-40"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.slice(0, 5).map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-lg text-[10px] font-medium
                 ${isActive ? 'text-teal-600' : 'text-slate-400'}`
              }
              aria-label={label}
            >
              <Icon size={20} strokeWidth={2} />
              <span>{label.split(' ')[0]}</span>
            </NavLink>
          ))}
        </nav>
        <div className="md:hidden h-16" />
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
      <div>
        <nav aria-label="Breadcrumb" className="text-xs text-slate-400 mb-1">
          Home <ChevronRight size={10} className="inline mx-0.5" /> {title}
        </nav>
        <h1 className="font-display text-2xl font-bold text-slate-800">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}
