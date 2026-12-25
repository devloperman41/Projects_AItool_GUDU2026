import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  Clock,
  CreditCard,
  FolderKanban,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import { Logo } from './Logo';
import { formatClock } from '../lib/format';
import type { AppView, PublicPage, TimerStatus, UserProfile } from '../lib/types';

interface WorkspaceShellProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onNavigatePublic: (page: PublicPage) => void;
  profile: UserProfile;
  timerStatus: TimerStatus;
  timerDisplaySeconds: number;
  planActive: boolean;
  daysRemaining: number;
  onSignOut: () => void;
  children: ReactNode;
}

const NAV_ITEMS: { id: AppView; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'timer', label: 'Focus Timer', icon: Clock },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'history', label: 'Time History', icon: History },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'billing', label: 'Billing & Plans', icon: CreditCard },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const VIEW_TITLES: Record<AppView, string> = {
  overview: 'Overview',
  timer: 'Focus Timer',
  projects: 'Projects & Earnings',
  history: 'Time History',
  analytics: 'Analytics',
  billing: 'Billing & Plans',
  settings: 'Settings',
};

export function WorkspaceShell({
  activeView,
  onSelectView,
  onNavigatePublic,
  profile,
  timerStatus,
  timerDisplaySeconds,
  planActive,
  daysRemaining,
  onSignOut,
  children,
}: WorkspaceShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const initials = (profile.displayName || 'F')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  const handleSelect = (view: AppView) => {
    onSelectView(view);
    setDrawerOpen(false);
  };

  const renderNavContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center justify-between border-b border-[#E6E7EE]">
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          className="cursor-pointer flex items-center"
          aria-label="Taskora Overview"
        >
          <Logo size="sm" />
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 text-[#525766] hover:text-[#14161D] cursor-pointer"
          aria-label="Close menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#F2EFFF] text-[#5B3FF6]'
                  : 'text-[#525766] hover:text-[#14161D] hover:bg-[#F2F2F6]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.id === 'timer' && timerStatus === 'running' && (
                <span className="font-mono tabular-nums text-xs text-[#5B3FF6]">
                  {formatClock(timerDisplaySeconds)}
                </span>
              )}
              {item.id === 'billing' && (
                <span
                  className={`font-mono tabular-nums text-[11px] font-medium ${
                    planActive ? 'text-[#15803D]' : 'text-[#5B3FF6]'
                  }`}
                >
                  {planActive ? `${daysRemaining}d left` : 'Pay'}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-4 py-4 border-t border-[#E6E7EE] space-y-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#14161D] text-white text-xs font-semibold flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-[#14161D] truncate">{profile.displayName}</p>
            <p className="text-xs text-[#6E7485] truncate">{profile.currency} · {profile.email}</p>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => onNavigatePublic('refunds')}
            className="text-xs text-[#6E7485] hover:text-[#14161D] transition-colors cursor-pointer"
          >
            Legal &amp; Billing
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525766] hover:text-[#B91C1C] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F8FA] text-[#14161D] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 lg:left-0 bg-white border-r border-[#E6E7EE] z-30">
        {renderNavContent()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#14161D]/40 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] bg-white h-full border-r border-[#E6E7EE] shadow-xl">
            {renderNavContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-[#E6E7EE] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#525766] hover:text-[#14161D] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#6E7485] hidden sm:inline">Workspace</span>
              <span className="text-[#D4D6E0] hidden sm:inline">/</span>
              <h1 className="font-semibold text-[#14161D] truncate">{VIEW_TITLES[activeView]}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {timerStatus === 'running' && activeView !== 'timer' && (
              <button
                type="button"
                onClick={() => onSelectView('timer')}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#5B3FF6] bg-[#F2EFFF] hover:bg-[#E7E2FF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                <span className="font-mono tabular-nums">{formatClock(timerDisplaySeconds)}</span>
              </button>
            )}
            {activeView !== 'billing' && (
              <button
                type="button"
                onClick={() => onSelectView('billing')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#5B3FF6] bg-[#F2EFFF] hover:bg-[#E7E2FF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                {planActive ? `Add days (${daysRemaining}d left)` : 'Plans & Pay'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectView(activeView === 'timer' ? 'history' : 'timer')}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#14161D] hover:bg-[#262936] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeView === 'timer' ? 'View history' : 'Open timer'}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-[1200px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
