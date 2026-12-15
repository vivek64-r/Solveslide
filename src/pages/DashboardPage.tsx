import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Coins,
  Download,
  FileQuestion,
  FileText,
  Megaphone,
  MessageSquare,
  Palette,
  Presentation,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  listActiveAnnouncements,
  listDownloads,
  listPresentations,
  listQuestionSets,
  listUserTemplates,
} from '../lib/firestoreService.ts';
import type { PresentationDoc, QuestionSetDoc, SlideTemplate } from '../types/canonical.ts';

export function DashboardPage() {
  const { user, profile } = useAuth();
  const [presentations, setPresentations] = useState<PresentationDoc[]>([]);
  const [questionSets, setQuestionSets] = useState<QuestionSetDoc[]>([]);
  const [templates, setTemplates] = useState<SlideTemplate[]>([]);
  const [downloads, setDownloads] = useState<Array<Record<string, unknown>>>([]);
  const [announcements, setAnnouncements] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const load = async () => {
      try {
        const [p, q, t, d, a] = await Promise.all([
          listPresentations(user.uid),
          listQuestionSets(user.uid),
          listUserTemplates(user.uid),
          listDownloads(user.uid),
          listActiveAnnouncements(),
        ]);
        if (!active) return;
        setPresentations(p);
        setQuestionSets(q);
        setTemplates(t);
        setDownloads(d as Array<Record<string, unknown>>);
        setAnnouncements(a as Array<Record<string, unknown>>);
      } catch (err) {
        console.error('Dashboard load error:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  const latestPres = presentations[0];

  const quickActions = [
    {
      to: '/presentation-generator',
      title: 'Slides Banao',
      desc: 'Green Board / Classroom PPT',
      icon: Presentation,
      iconBg: 'bg-amber-500 text-white',
      cardStyle: 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-900/50 hover:border-amber-400',
    },
    {
      to: '/question-generator',
      title: 'Questions Banao',
      desc: 'MCQ, Short & Long Qs',
      icon: FileQuestion,
      iconBg: 'bg-emerald-500 text-white',
      cardStyle: 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-900/50 hover:border-emerald-400',
    },
    {
      to: '/question-generator?tab=paper',
      title: 'Question Paper',
      desc: 'Exam Paper + Answer Key',
      icon: FileText,
      iconBg: 'bg-indigo-500 text-white',
      cardStyle: 'bg-indigo-50/70 dark:bg-indigo-950/20 border-indigo-200/80 dark:border-indigo-900/50 hover:border-indigo-400',
    },
    {
      to: '/question-generator?mode=upload',
      title: 'Book Photo / PDF',
      desc: 'Photo se sawal nikalo',
      icon: Upload,
      iconBg: 'bg-sky-500 text-white',
      cardStyle: 'bg-sky-50/70 dark:bg-sky-950/20 border-sky-200/80 dark:border-sky-900/50 hover:border-sky-400',
    },
    {
      to: '/template-studio',
      title: 'Apna Template Add Karo',
      desc: 'Example slide photo upload karo',
      icon: Palette,
      iconBg: 'bg-rose-500 text-white',
      cardStyle: 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200/80 dark:border-rose-900/50 hover:border-rose-400',
    },
    {
      to: latestPres ? `/editor/${latestPres.id}` : '/ai-chat',
      title: latestPres ? 'Edit Continue Karo' : 'AI Chat (Hindi/Eng)',
      desc: latestPres ? latestPres.title : 'Bol kar / likh kar banao',
      icon: MessageSquare,
      iconBg: 'bg-violet-500 text-white',
      cardStyle: 'bg-violet-50/70 dark:bg-violet-950/20 border-violet-200/80 dark:border-violet-900/50 hover:border-violet-400',
    },
  ];

  return (
    <AppShell
      title="Dashboard"
      actions={
        <Link
          to="/billing"
          className="px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-fuchsia-600 hover:opacity-95 rounded-xl whitespace-nowrap shadow-xs"
        >
          Upgrade
        </Link>
      }
    >
      <div className="space-y-7">
        {/* Compact Colorful Welcome Banner */}
        <div className="p-6 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md shadow-indigo-500/15">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight">
              Hi, {profile?.displayName || user?.displayName || 'Creator'}
            </h2>
            <p className="text-xs text-indigo-100 mt-1 capitalize">
              {profile?.planId || 'free'} plan · {profile?.credits ?? 0} credits
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/ai-chat"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold bg-white text-indigo-700 hover:bg-indigo-50 rounded-xl transition-colors"
            >
              <Sparkles className="w-4 h-4 text-fuchsia-600" />
              AI Chat
            </Link>
            <Link
              to="/presentation-generator"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold bg-white/15 hover:bg-white/25 text-white border border-white/25 rounded-xl transition-colors"
            >
              New Slides
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Announcements */}
        {announcements.length > 0 && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-3">
            <Megaphone className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-slate-900 dark:text-white">
                {String(announcements[0].title || 'Update')}
              </p>
              <p className="text-slate-600 dark:text-slate-300 text-xs mt-0.5">
                {String(announcements[0].message || '')}
              </p>
            </div>
          </div>
        )}

        {/* Color-Coded KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            to="/credits"
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 hover:border-indigo-400 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Credits</span>
              <Coins className="w-4 h-4 text-indigo-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
              {profile?.credits ?? 0}
            </p>
          </Link>

          <Link
            to="/my-presentations"
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-amber-100 dark:border-slate-800 hover:border-amber-400 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Slides</span>
              <Presentation className="w-4 h-4 text-amber-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {presentations.length}
            </p>
          </Link>

          <Link
            to="/my-questions"
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-100 dark:border-slate-800 hover:border-emerald-400 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Question Sets</span>
              <FileQuestion className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {questionSets.length}
            </p>
          </Link>

          <Link
            to="/downloads"
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-rose-100 dark:border-slate-800 hover:border-rose-400 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Exports / Templates</span>
              <Download className="w-4 h-4 text-rose-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
              {downloads.length} / {templates.length}
            </p>
          </Link>
        </div>

        {/* 6 Colorful Quick Actions */}
        <div>
          <h3 className="font-display text-base font-bold mb-3">Quick Actions</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <Link
                  key={act.title}
                  to={act.to}
                  className={`p-4 rounded-2xl border transition-all flex items-center gap-4 hover:-translate-y-0.5 ${act.cardStyle}`}
                >
                  <div className={`w-10 h-10 rounded-xl ${act.iconBg} flex items-center justify-center shrink-0 shadow-xs`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-slate-900 dark:text-white">{act.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{act.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Recent Work */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold">Recent Slides</h3>
              <Link to="/my-presentations" className="text-xs font-semibold text-amber-600 hover:underline">
                View all
              </Link>
            </div>
            {loading ? (
              <div className="space-y-3">
                <div className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                <div className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              </div>
            ) : presentations.length === 0 ? (
              <div className="py-7 text-center">
                <p className="text-sm text-slate-500">No slides yet</p>
                <Link
                  to="/presentation-generator"
                  className="mt-3 inline-block px-4 py-2 text-xs font-semibold text-white bg-amber-500 hover:bg-amber-600 rounded-xl"
                >
                  Create Slides
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {presentations.slice(0, 5).map((p) => (
                  <Link
                    key={p.id}
                    to={`/editor/${p.id}`}
                    className="py-3 flex items-center justify-between gap-3 hover:text-indigo-600 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center shrink-0">
                        <Presentation className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{p.title}</p>
                        <p className="text-xs text-slate-500">
                          {p.slideCount} slides · {p.aspectRatio}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 shrink-0 text-slate-400" />
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold">Recent Questions</h3>
              <Link to="/my-questions" className="text-xs font-semibold text-emerald-600 hover:underline">
                View all
              </Link>
            </div>
            {loading ? (
              <div className="space-y-3">
                <div className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                <div className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              </div>
            ) : questionSets.length === 0 ? (
              <div className="py-7 text-center">
                <p className="text-sm text-slate-500">No question sets yet</p>
                <Link
                  to="/question-generator"
                  className="mt-3 inline-block px-4 py-2 text-xs font-semibold text-white bg-emerald-500 hover:bg-emerald-600 rounded-xl"
                >
                  Generate Questions
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {questionSets.slice(0, 5).map((qs) => (
                  <Link
                    key={qs.id}
                    to="/my-questions"
                    className="py-3 flex items-center justify-between gap-3 hover:text-emerald-600 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center shrink-0">
                        <FileQuestion className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{qs.title}</p>
                        <p className="text-xs text-slate-500">
                          {qs.questions?.length || 0} Qs · {qs.subject}
                        </p>
                      </div>
                    </div>
                    <Download className="w-4 h-4 shrink-0 text-slate-400" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export function QuickCreatePage() {
  const flows = [
    {
      to: '/ai-chat',
      title: 'AI Chat',
      desc: 'Hindi, English or Hinglish prompt.',
      icon: MessageSquare,
      iconBg: 'bg-violet-500 text-white',
      cardBg: 'bg-violet-50/70 dark:bg-violet-950/20 border-violet-200/80 dark:border-violet-900/50 hover:border-violet-400',
    },
    {
      to: '/presentation-generator',
      title: 'Presentation Generator',
      desc: 'Create editable slides with templates.',
      icon: Presentation,
      iconBg: 'bg-amber-500 text-white',
      cardBg: 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-900/50 hover:border-amber-400',
    },
    {
      to: '/question-generator',
      title: 'Question Generator',
      desc: 'MCQs, subjective & exam papers.',
      icon: FileQuestion,
      iconBg: 'bg-emerald-500 text-white',
      cardBg: 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-900/50 hover:border-emerald-400',
    },
    {
      to: '/question-generator?mode=upload',
      title: 'PDF / Photo OCR',
      desc: 'Extract questions from book photos.',
      icon: Upload,
      iconBg: 'bg-sky-500 text-white',
      cardBg: 'bg-sky-50/70 dark:bg-sky-950/20 border-sky-200/80 dark:border-sky-900/50 hover:border-sky-400',
    },
    {
      to: '/template-studio',
      title: 'Template Studio',
      desc: 'Design your own reusable template.',
      icon: Palette,
      iconBg: 'bg-rose-500 text-white',
      cardBg: 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200/80 dark:border-rose-900/50 hover:border-rose-400',
    },
  ];

  return (
    <AppShell title="Create New">
      <div className="max-w-4xl">
        <div className="grid sm:grid-cols-2 gap-4">
          {flows.map((f) => {
            const Icon = f.icon;
            return (
              <Link
                key={f.title}
                to={f.to}
                className={`p-5 rounded-2xl border transition-all flex items-center gap-4 hover:-translate-y-0.5 ${f.cardBg}`}
              >
                <div className={`w-12 h-12 rounded-xl ${f.iconBg} flex items-center justify-center shrink-0 shadow-xs`}>
                  <Icon className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">{f.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{f.desc}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </Link>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
