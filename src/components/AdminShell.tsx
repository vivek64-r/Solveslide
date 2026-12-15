import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  Coins,
  CreditCard,
  FileQuestion,
  HardDrive,
  LayoutDashboard,
  LayoutTemplate,
  LifeBuoy,
  Megaphone,
  Menu,
  Receipt,
  ScrollText,
  Settings,
  Tag,
  Users,
  X,
} from 'lucide-react';

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard },
  { to: '/admin/templates', label: 'AI Templates', icon: LayoutTemplate },
  { to: '/admin/books', label: 'Books Library', icon: BookOpen },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/questions', label: 'Questions', icon: FileQuestion },
  { to: '/admin/subscriptions', label: 'Subscriptions', icon: CreditCard },
  { to: '/admin/payments', label: 'Payments', icon: Receipt },
  { to: '/admin/credits', label: 'Credit Rules', icon: Coins },
  { to: '/admin/ai-usage', label: 'AI Usage', icon: Activity },
  { to: '/admin/failed-jobs', label: 'Failed Jobs', icon: AlertTriangle },
  { to: '/admin/storage', label: 'Storage', icon: HardDrive },
  { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
  { to: '/admin/coupons', label: 'Coupons', icon: Tag },
  { to: '/admin/support', label: 'Support', icon: LifeBuoy },
  { to: '/admin/settings', label: 'System Settings', icon: Settings },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText },
];

export function AdminShell({ title, children }: { title: string; children: React.ReactNode }) {
  const location = useLocation();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-[#FAFAFB] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <Link to="/admin" className="font-display text-base font-bold">
            VidyaDeck Admin
          </Link>
          <button type="button" onClick={() => setOpen(false)} className="lg:hidden p-1.5">
            <X className="w-5 h-5" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-blue-600'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-200 dark:border-slate-800">
          <Link
            to="/dashboard"
            className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Workspace
          </Link>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center gap-3">
          <button type="button" onClick={() => setOpen(true)} className="lg:hidden p-2">
            <Menu className="w-5 h-5" />
          </button>
          <h1 className="font-display text-lg font-semibold">{title}</h1>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
