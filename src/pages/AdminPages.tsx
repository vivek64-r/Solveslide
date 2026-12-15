import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router-dom';
import { BookOpen, LayoutTemplate } from 'lucide-react';
import { AdminShell } from '../components/AdminShell.tsx';
import { AdminAiTemplateManager } from '../components/AdminAiTemplateManager.tsx';
import { AdminBooksManager } from '../components/AdminBooksManager.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import {
  adminAdjustUser,
  adminCreateAnnouncement,
  adminCreateCoupon,
  adminListCollection,
  adminReplyTicket,
  adminSavePlatformConfig,
} from '../lib/firestoreService.ts';
import type { PlatformConfig, UserProfileDoc } from '../types/canonical.ts';

export type AdminSection =
  | 'overview'
  | 'users'
  | 'analytics'
  | 'templates'
  | 'books'
  | 'questions'
  | 'subscriptions'
  | 'payments'
  | 'credits'
  | 'ai-usage'
  | 'failed-jobs'
  | 'storage'
  | 'announcements'
  | 'coupons'
  | 'support'
  | 'settings'
  | 'audit-logs';

const TITLES: Record<AdminSection, string> = {
  overview: 'Admin Overview',
  users: 'User Management',
  analytics: 'Product Analytics',
  templates: 'AI Slide Templates (Admin Only)',
  books: 'Books & Chapters Library (Admin Only)',
  questions: 'Question Sets & Bank Oversight',
  subscriptions: 'Subscription Plans',
  payments: 'Payments & Gateways',
  credits: 'Credit Rules & Pricing',
  'ai-usage': 'AI Engine & Token Telemetry',
  'failed-jobs': 'Failed AI Jobs',
  storage: 'Uploads & Storage Usage',
  announcements: 'Announcements',
  coupons: 'Promotional Coupons',
  support: 'Support Tickets',
  settings: 'System & Advertisement Controls',
  'audit-logs': 'Admin Audit Logs',
};

export function AdminSectionPage({ section }: { section: AdminSection }) {
  const { user, platformConfig, refreshPlatformConfig } = useAuth();
  const [users, setUsers] = useState<UserProfileDoc[]>([]);
  const [presentations, setPresentations] = useState<Array<Record<string, unknown>>>([]);
  const [questionSets, setQuestionSets] = useState<Array<Record<string, unknown>>>([]);
  const [downloads, setDownloads] = useState<Array<Record<string, unknown>>>([]);
  const [uploads, setUploads] = useState<Array<Record<string, unknown>>>([]);
  const [announcements, setAnnouncements] = useState<Array<Record<string, unknown>>>([]);
  const [coupons, setCoupons] = useState<Array<Record<string, unknown>>>([]);
  const [tickets, setTickets] = useState<Array<Record<string, unknown>>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);
  const [telemetry, setTelemetry] = useState<{
    activeModel: string;
    usageLogs: Array<Record<string, unknown>>;
    failedJobs: Array<Record<string, unknown>>;
    gateways: { razorpay: boolean; stripe: boolean; email: boolean };
  } | null>(null);

  const [configDraft, setConfigDraft] = useState<PlatformConfig>(platformConfig);
  const [userSearch, setUserSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  // Forms
  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');
  const [cpnCode, setCpnCode] = useState('');
  const [cpnPercent, setCpnPercent] = useState(20);
  const [cpnMax, setCpnMax] = useState(100);
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});

  useEffect(() => {
    setConfigDraft(platformConfig);
  }, [platformConfig]);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setLoading(true);
      try {
        const [u, p, q, d, up, a, c, t, logs, telRes] = await Promise.all([
          adminListCollection('users', 100),
          adminListCollection('presentations', 100),
          adminListCollection('questionSets', 100),
          adminListCollection('downloads', 100),
          adminListCollection('uploadedDocs', 50),
          adminListCollection('announcements', 30),
          adminListCollection('coupons', 30),
          adminListCollection('supportTickets', 50),
          adminListCollection('auditLogs', 50),
          authFetch('/api/admin/telemetry').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (!active) return;
        setUsers(u as unknown as UserProfileDoc[]);
        setPresentations(p as Array<Record<string, unknown>>);
        setQuestionSets(q as Array<Record<string, unknown>>);
        setDownloads(d as Array<Record<string, unknown>>);
        setUploads(up as Array<Record<string, unknown>>);
        setAnnouncements(a as Array<Record<string, unknown>>);
        setCoupons(c as Array<Record<string, unknown>>);
        setTickets(t as Array<Record<string, unknown>>);
        setAuditLogs(logs as Array<Record<string, unknown>>);
        if (telRes) setTelemetry(telRes);
      } catch (err) {
        console.error('Admin load error:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadAll();
    return () => {
      active = false;
    };
  }, [section]);

  const handleSaveConfig = async () => {
    if (!user) return;
    await adminSavePlatformConfig(user.uid, user.email || '', configDraft);
    await authFetch('/api/admin/ai-model', {
      method: 'POST',
      body: JSON.stringify({ model: configDraft.aiModel }),
    }).catch(() => {});
    await refreshPlatformConfig();
    setNotice('Platform settings saved and recorded in audit log.');
  };

  const handleAdjustCredits = async (target: UserProfileDoc, delta: number) => {
    if (!user) return;
    const nextCredits = Math.max(0, (target.credits || 0) + delta);
    await adminAdjustUser(
      user.uid,
      user.email || '',
      target.uid,
      { credits: nextCredits },
      `Admin ${delta >= 0 ? 'grant' : 'deduction'} (${delta} credits)`,
    );
    setUsers((prev) => prev.map((u) => (u.uid === target.uid ? { ...u, credits: nextCredits } : u)));
    setNotice(`Updated credits for ${target.email} to ${nextCredits}.`);
  };

  const handleToggleSuspend = async (target: UserProfileDoc) => {
    if (!user) return;
    const nextStatus = target.status === 'suspended' ? 'active' : 'suspended';
    await adminAdjustUser(
      user.uid,
      user.email || '',
      target.uid,
      { status: nextStatus },
      `Admin set status to ${nextStatus}`,
    );
    setUsers((prev) => prev.map((u) => (u.uid === target.uid ? { ...u, status: nextStatus } : u)));
    setNotice(`User ${target.email} marked ${nextStatus}.`);
  };

  const chartData = [
    { name: 'Users', count: users.length },
    { name: 'Decks', count: presentations.length },
    { name: 'Q-Sets', count: questionSets.length },
    { name: 'Exports', count: downloads.length },
    { name: 'Uploads', count: uploads.length },
  ];

  const totalStorageKb = Math.round(
    uploads.reduce((acc, u) => acc + Number(u.sizeBytes || 0), 0) / 1024,
  );

  return (
    <AdminShell title={TITLES[section]}>
      <div className="space-y-6">
        {notice && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        )}

        {loading && <div className="text-xs text-slate-500">Syncing admin telemetry...</div>}

        {/* OVERVIEW & ANALYTICS */}
        {(section === 'overview' || section === 'analytics') && (
          <>
            <div className="grid sm:grid-cols-2 gap-4">
              <Link
                to="/admin/templates"
                className="p-5 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white shadow-md hover:opacity-95 transition-opacity flex items-center gap-4"
              >
                <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <LayoutTemplate className="w-6 h-6" />
                </div>
                <div>
                  <p className="font-display text-base font-bold">AI Slide Photo se Template Banao</p>
                  <p className="text-xs text-indigo-100 mt-0.5">
                    Slide ka photo upload karo → AI template bana kar sabhi users ke liye add kar dega
                  </p>
                </div>
              </Link>
              <Link
                to="/admin/books"
                className="p-5 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white shadow-md hover:opacity-95 transition-opacity flex items-center gap-4"
              >
                <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <BookOpen className="w-6 h-6" />
                </div>
                <div>
                  <p className="font-display text-base font-bold">Books & Chapters Upload Karo</p>
                  <p className="text-xs text-emerald-100 mt-0.5">
                    Sabhi class ki book chapters daalo jisse AI seedha kitab se slides bana de
                  </p>
                </div>
              </Link>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                <p className="text-xs text-slate-500">Registered Users</p>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums">{users.length}</p>
              </div>
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                <p className="text-xs text-slate-500">Presentations Created</p>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums">{presentations.length}</p>
              </div>
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                <p className="text-xs text-slate-500">Question Sets Generated</p>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums">{questionSets.length}</p>
              </div>
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                <p className="text-xs text-slate-500">Total Exports / Failed Jobs</p>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums">
                  {downloads.length} / {telemetry?.failedJobs.length ?? 0}
                </p>
              </div>
            </div>

            <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
              <h2 className="font-display text-base font-semibold mb-4">Platform Activity Distribution</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" fontSize={12} />
                    <YAxis fontSize={12} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#2563EB" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}

        {/* USER MANAGEMENT */}
        {section === 'users' && (
          <div className="space-y-4">
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by email or name..."
              className="w-full max-w-md px-3.5 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role / Plan</th>
                    <th className="px-4 py-3 text-right">Credits</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users
                    .filter((u) =>
                      `${u.email} ${u.displayName}`.toLowerCase().includes(userSearch.toLowerCase()),
                    )
                    .map((u) => (
                      <tr key={u.uid}>
                        <td className="px-4 py-3">
                          <p className="font-medium">{u.displayName}</p>
                          <p className="text-xs text-slate-500">{u.email}</p>
                        </td>
                        <td className="px-4 py-3 text-xs capitalize">
                          {u.role} · {u.planId}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{u.credits}</td>
                        <td className="px-4 py-3 text-xs capitalize">{u.status}</td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void handleAdjustCredits(u, 100)}
                            className="px-2.5 py-1 text-xs font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 rounded"
                          >
                            +100 cr
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleSuspend(u)}
                            className="px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded"
                          >
                            {u.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* AI TEMPLATES (ADMIN ONLY) */}
        {section === 'templates' && (
          <AdminAiTemplateManager onNotify={setNotice} />
        )}

        {/* BOOKS & CHAPTERS LIBRARY (ADMIN ONLY) */}
        {section === 'books' && (
          <AdminBooksManager onNotify={setNotice} />
        )}

        {/* QUESTIONS OVERSIGHT */}
        {section === 'questions' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Language</th>
                  <th className="px-4 py-3 text-right">Questions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {questionSets.map((q) => (
                  <tr key={String(q.id)}>
                    <td className="px-4 py-3 font-medium">{String(q.title || '')}</td>
                    <td className="px-4 py-3 text-xs">{String(q.subject || '')}</td>
                    <td className="px-4 py-3 text-xs">{String(q.language || '')}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">
                      {Array.isArray(q.questions) ? q.questions.length : 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* CREDITS, SUBSCRIPTIONS, SETTINGS */}
        {(section === 'credits' || section === 'subscriptions' || section === 'settings') && (
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-6 max-w-3xl">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Active Server AI Model</label>
                <select
                  value={configDraft.aiModel}
                  onChange={(e) => setConfigDraft({ ...configDraft, aiModel: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="gemini-4-hydrogen">gemini-4-hydrogen (Recommended)</option>
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fast / Low Cost)</option>
                </select>
              </div>
              <div className="flex items-center gap-4 pt-5 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={configDraft.maintenanceMode}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, maintenanceMode: e.target.checked })
                    }
                  />
                  Maintenance Mode
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={configDraft.ads.enabled}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        ads: { ...configDraft.ads, enabled: e.target.checked },
                      })
                    }
                  />
                  Enable Ads (Free Tier Only)
                </label>
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold mb-3">Configurable Credit Rules</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                {(
                  [
                    ['mcqPer10', '10 MCQs'],
                    ['subjectivePer10', '10 Subjective'],
                    ['slidesPer10', '10 Slides'],
                    ['regenerateSlide', '1 Slide Rewrite'],
                    ['documentOcrPerPage', 'OCR / Page'],
                    ['chatTurn', 'AI Chat Turn'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-slate-500 mb-1">{label}</label>
                    <input
                      type="number"
                      min={0}
                      value={configDraft.creditCosts[key]}
                      onChange={(e) =>
                        setConfigDraft({
                          ...configDraft,
                          creditCosts: {
                            ...configDraft.creditCosts,
                            [key]: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 font-mono bg-transparent border border-slate-200 dark:border-slate-700 rounded"
                    />
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleSaveConfig()}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              Save Platform Configuration
            </button>
          </div>
        )}

        {/* PAYMENTS */}
        {section === 'payments' && (
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
            <h2 className="font-display text-base font-semibold">Payment Gateway Integration Status</h2>
            <div className="grid sm:grid-cols-3 gap-4 text-sm">
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
                <p className="font-medium">Razorpay (INR / UPI / Cards)</p>
                <p className="text-xs text-slate-500 mt-1">
                  Status: {telemetry?.gateways.razorpay ? 'Connected' : 'Credentials required (RAZORPAY_KEY_ID)'}
                </p>
              </div>
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
                <p className="font-medium">Stripe (International)</p>
                <p className="text-xs text-slate-500 mt-1">
                  Status: {telemetry?.gateways.stripe ? 'Connected' : 'Credentials required (STRIPE_SECRET_KEY)'}
                </p>
              </div>
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
                <p className="font-medium">Email Notifications (Resend)</p>
                <p className="text-xs text-slate-500 mt-1">
                  Status: {telemetry?.gateways.email ? 'Connected' : 'Optional (RESEND_API_KEY)'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* AI USAGE & FAILED JOBS */}
        {(section === 'ai-usage' || section === 'failed-jobs') && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">Operation</th>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3 text-right">Tokens (In/Out)</th>
                  <th className="px-4 py-3 text-right">Duration</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(section === 'failed-jobs' ? telemetry?.failedJobs || [] : telemetry?.usageLogs || []).map(
                  (log) => (
                    <tr key={String(log.id)}>
                      <td className="px-4 py-3 font-mono text-xs">{String(log.operation)}</td>
                      <td className="px-4 py-3 font-mono text-xs">{String(log.model)}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">
                        {String(log.inputTokens)} / {String(log.outputTokens)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{String(log.durationMs)} ms</td>
                      <td className="px-4 py-3 text-xs">
                        {String(log.status)} {log.errorMessage ? `— ${String(log.errorMessage)}` : ''}
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* STORAGE */}
        {section === 'storage' && (
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
            <p className="text-sm">
              Total extracted document records: <strong className="font-mono">{uploads.length}</strong> · Aggregate upload volume:{' '}
              <strong className="font-mono">{totalStorageKb} KB</strong>
            </p>
          </div>
        )}

        {/* ANNOUNCEMENTS */}
        {section === 'announcements' && (
          <div className="space-y-6 max-w-2xl">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!user || !annTitle.trim()) return;
                await adminCreateAnnouncement(user.uid, user.email || '', annTitle, annMsg);
                setAnnTitle('');
                setAnnMsg('');
                setNotice('Announcement published to all user dashboards.');
                const fresh = await adminListCollection('announcements', 30);
                setAnnouncements(fresh as Array<Record<string, unknown>>);
              }}
              className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3"
            >
              <h3 className="font-display text-sm font-semibold">Publish Announcement</h3>
              <input required value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Title" className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
              <textarea required rows={3} value={annMsg} onChange={(e) => setAnnMsg(e.target.value)} placeholder="Message shown on user dashboards..." className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg">
                Publish
              </button>
            </form>
            <div className="space-y-2">
              {announcements.map((a) => (
                <div key={String(a.id)} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm">
                  <p className="font-semibold">{String(a.title)}</p>
                  <p className="text-xs text-slate-500 mt-1">{String(a.message)}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* COUPONS */}
        {section === 'coupons' && (
          <div className="space-y-6 max-w-2xl">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!user || !cpnCode.trim()) return;
                await adminCreateCoupon(user.uid, user.email || '', cpnCode, cpnPercent, cpnMax);
                setCpnCode('');
                setNotice(`Coupon ${cpnCode.toUpperCase()} created.`);
                const fresh = await adminListCollection('coupons', 30);
                setCoupons(fresh as Array<Record<string, unknown>>);
              }}
              className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid sm:grid-cols-4 gap-3 items-end"
            >
              <div>
                <label className="block text-xs text-slate-500 mb-1">Code</label>
                <input required value={cpnCode} onChange={(e) => setCpnCode(e.target.value)} placeholder="VIDYA20" className="w-full px-3 py-2 text-sm font-mono uppercase bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Discount %</label>
                <input type="number" min={1} max={100} value={cpnPercent} onChange={(e) => setCpnPercent(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Max Uses</label>
                <input type="number" min={1} value={cpnMax} onChange={(e) => setCpnMax(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
              </div>
              <button type="submit" className="py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg">
                Create Coupon
              </button>
            </form>
            <div className="space-y-2">
              {coupons.map((c) => (
                <div key={String(c.id)} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex justify-between text-xs">
                  <span className="font-mono font-bold">{String(c.code)}</span>
                  <span>{String(c.discountPercent)}% off · {String(c.redeemedCount)}/{String(c.maxRedemptions)} used</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SUPPORT TICKETS */}
        {section === 'support' && (
          <div className="space-y-4">
            {tickets.map((t) => {
              const id = String(t.id);
              return (
                <div key={id} className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{String(t.subject)}</span>
                    <span className="text-xs capitalize text-blue-600">{String(t.status)}</span>
                  </div>
                  <p className="text-xs text-slate-500">{String(t.email)} — {String(t.message)}</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={replyMap[id] || ''}
                      onChange={(e) => setReplyMap({ ...replyMap, [id]: e.target.value })}
                      placeholder="Write admin reply..."
                      className="flex-1 px-3 py-1.5 text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!user || !replyMap[id]) return;
                        await adminReplyTicket(user.uid, user.email || '', id, replyMap[id], 'resolved');
                        setNotice(`Ticket ${id} marked resolved.`);
                        const fresh = await adminListCollection('supportTickets', 50);
                        setTickets(fresh as Array<Record<string, unknown>>);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg"
                    >
                      Reply & Resolve
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* AUDIT LOGS */}
        {section === 'audit-logs' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.map((l) => (
                  <tr key={String(l.id)}>
                    <td className="px-4 py-3 text-xs">{String(l.actorEmail)}</td>
                    <td className="px-4 py-3 font-mono text-xs">{String(l.action)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">{String(l.details)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
