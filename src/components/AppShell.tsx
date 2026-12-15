import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  ChevronDown,
  Coins,
  CreditCard,
  Download,
  FileQuestion,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  PlusCircle,
  Presentation,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useTheme } from '../contexts/ThemeContext.tsx';

interface AppShellProps {
  title: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
  fullBleed?: boolean;
}

export function AppShell({ title, children, actions, fullBleed = false }: AppShellProps) {
  const { profile, isAdmin, signOutUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const accountPaths = ['/credits', '/billing', '/profile', '/settings', '/help'];
  const [accountOpen, setAccountOpen] = useState(accountPaths.includes(location.pathname));

  const mainNav = [
    {
      to: '/dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      iconColor: 'text-indigo-600 dark:text-indigo-400',
      activeBg: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300',
    },
    {
      to: '/ai-chat',
      label: 'AI Chat',
      icon: MessageSquare,
      iconColor: 'text-violet-600 dark:text-violet-400',
      activeBg: 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300',
    },
    {
      to: '/presentation-generator',
      label: 'Slide Generator',
      icon: Presentation,
      iconColor: 'text-amber-600 dark:text-amber-400',
      activeBg: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300',
    },
    {
      to: '/question-generator',
      label: 'Questions',
      icon: FileQuestion,
      iconColor: 'text-emerald-600 dark:text-emerald-400',
      activeBg: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300',
    },
    {
      to: '/create',
      label: 'Quick Create',
      icon: PlusCircle,
      iconColor: 'text-fuchsia-600 dark:text-fuchsia-400',
      activeBg: 'bg-fuchsia-50 dark:bg-fuchsia-950/50 text-fuchsia-700 dark:text-fuchsia-300',
    },
  ];

  const libraryNav = [
    {
      to: '/my-presentations',
      label: 'My Slides',
      icon: FolderKanban,
      iconColor: 'text-orange-500 dark:text-orange-400',
      activeBg: 'bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300',
    },
    {
      to: '/my-questions',
      label: 'Question Sets',
      icon: FileQuestion,
      iconColor: 'text-teal-600 dark:text-teal-400',
      activeBg: 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300',
    },
    {
      to: '/question-bank',
      label: 'Question Bank',
      icon: BookOpen,
      iconColor: 'text-cyan-600 dark:text-cyan-400',
      activeBg: 'bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300',
    },
    {
      to: '/my-templates',
      label: 'Templates',
      icon: LayoutTemplate,
      iconColor: 'text-rose-500 dark:text-rose-400',
      activeBg: 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300',
    },
    {
      to: '/template-studio',
      label: 'Template Studio',
      icon: Palette,
      iconColor: 'text-pink-600 dark:text-pink-400',
      activeBg: 'bg-pink-50 dark:bg-pink-950/50 text-pink-700 dark:text-pink-300',
    },
    {
      to: '/downloads',
      label: 'Downloads',
      icon: Download,
      iconColor: 'text-sky-600 dark:text-sky-400',
      activeBg: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300',
    },
  ];

  const accountNav = [
    { to: '/credits', label: 'Credits', icon: Coins, iconColor: 'text-amber-500' },
    { to: '/billing', label: 'Plans', icon: CreditCard, iconColor: 'text-indigo-500' },
    { to: '/profile', label: 'Profile', icon: User, iconColor: 'text-violet-500' },
    { to: '/settings', label: 'Settings', icon: Settings, iconColor: 'text-slate-500' },
    { to: '/help', label: 'Support', icon: HelpCircle, iconColor: 'text-emerald-500' },
  ];

  const mobileTabs = [
    { to: '/dashboard', label: 'Home', icon: LayoutDashboard, color: 'text-indigo-600 dark:text-indigo-400' },
    { to: '/ai-chat', label: 'AI Chat', icon: MessageSquare, color: 'text-violet-600 dark:text-violet-400' },
    { to: '/question-generator', label: 'Questions', icon: FileQuestion, color: 'text-emerald-600 dark:text-emerald-400' },
    { to: '/presentation-generator', label: 'Slides', icon: Presentation, color: 'text-amber-600 dark:text-amber-400' },
    { to: '/my-presentations', label: 'Library', icon: FolderKanban, color: 'text-orange-600 dark:text-orange-400' },
  ];

  const handleLogout = async () => {
    await signOutUser();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex bg-[#FAF9FF] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Clean, Color-Coded Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-white dark:bg-slate-900 border-r border-indigo-100/80 dark:border-slate-800 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-indigo-100/70 dark:border-slate-800 shrink-0">
          <Link to="/dashboard" className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-500 text-white flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4" />
            </span>
            <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
              VidyaDeck
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {/* Primary Create Group */}
          <div className="space-y-1">
            {mainNav.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? `${item.activeBg} font-semibold`
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${item.iconColor}`} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>

          {/* Library Group */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-1">
            <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Library
            </div>
            {libraryNav.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? `${item.activeBg} font-semibold`
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${item.iconColor}`} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>

          {/* Collapsible Account Section (reduces clutter) */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80">
            <button
              type="button"
              onClick={() => setAccountOpen((o) => !o)}
              className="w-full px-3 py-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <span>Account</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${accountOpen ? 'rotate-180' : ''}`} />
            </button>
            {accountOpen && (
              <div className="mt-1 space-y-0.5">
                {accountNav.map((item) => {
                  const Icon = item.icon;
                  const active = location.pathname === item.to;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-semibold'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${item.iconColor}`} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {isAdmin && (
            <div className="pt-2">
              <Link
                to="/admin"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-amber-800 dark:text-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/40 dark:to-orange-950/40 border border-amber-200/70 dark:border-amber-800/50 hover:opacity-90 transition-opacity"
              >
                <ShieldCheck className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>Admin Panel</span>
              </Link>
            </div>
          )}
        </nav>

        {/* Compact Colorful Credits & User Footer */}
        <div className="p-3.5 border-t border-indigo-100/70 dark:border-slate-800 space-y-3 shrink-0">
          <Link
            to="/credits"
            className="flex items-center justify-between px-3 py-2 rounded-xl bg-gradient-to-r from-indigo-50 via-violet-50 to-fuchsia-50 dark:from-indigo-950/40 dark:to-violet-950/40 border border-indigo-100 dark:border-indigo-900/50"
          >
            <span className="text-xs font-medium text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 text-amber-500" />
              Credits
            </span>
            <span className="font-mono text-xs font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
              {profile?.credits ?? 0}
            </span>
          </Link>

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{profile?.displayName || 'User'}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate capitalize">
                {profile?.planId || 'free'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 lg:pb-0">
        <header className="h-14 sm:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-indigo-100/70 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-bold truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {actions}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-xl border border-indigo-100 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>
          </div>
        </header>

        <main className={fullBleed ? 'flex-1 min-h-0' : 'flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto'}>
          {children}
        </main>
      </div>

      {/* Colorful Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-indigo-100 dark:border-slate-800 h-14 grid grid-cols-5">
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const active = location.pathname === tab.to;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? `${tab.color} font-semibold` : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
