import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ImagePlus, Presentation } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { BookChapterPicker } from '../components/BookChapterPicker.tsx';
import { SlideCanvasPreview } from '../components/SlideCanvasPreview.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { BUILTIN_TEMPLATES } from '../data/templates.ts';
import { CLASS_LEVELS, estimatePresentationCredits } from '../data/platformConfig.ts';
import { buildSlidesFromSpecs, type StructuredSlideSpec } from '../lib/layoutEngine.ts';
import {
  createNotification,
  createPresentation,
  listBookChapters,
  listPublicTemplates,
  listUserTemplates,
} from '../lib/firestoreService.ts';
import type { AspectRatio, BookChapterDoc, SlideTemplate } from '../types/canonical.ts';

export function PresentationGeneratorPage() {
  const { user, profile, platformConfig, spendCredits } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [userTemplates, setUserTemplates] = useState<SlideTemplate[]>([]);
  const [publicTemplates, setPublicTemplates] = useState<SlideTemplate[]>([]);
  const [bookChapters, setBookChapters] = useState<BookChapterDoc[]>([]);
  const [selectedBookChapterId, setSelectedBookChapterId] = useState<string | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    searchParams.get('template') || BUILTIN_TEMPLATES[0].id,
  );
  const [topic, setTopic] = useState('त्रिकोणमिति (Trigonometry)');
  const [className, setClassName] = useState('Class 10');
  const [subject, setSubject] = useState('Maths');
  const [language, setLanguage] = useState<string>(profile?.preferredLanguage || 'Hindi');
  const [slideCount, setSlideCount] = useState(10);
  const [audience, setAudience] = useState('Students');
  const [depth, setDepth] = useState<'Overview' | 'Standard' | 'Detailed'>('Standard');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [includeQuizSlides, setIncludeQuizSlides] = useState(true);
  const [instituteName, setInstituteName] = useState(profile?.institution || '');
  const [teacherName, setTeacherName] = useState(profile?.displayName || '');
  const [footerText, setFooterText] = useState('');
  const [sourceContent, setSourceContent] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (profile) {
      if (!instituteName && profile.institution) setInstituteName(profile.institution);
      if (!teacherName && profile.displayName) setTeacherName(profile.displayName);
    }
  }, [profile]);

  useEffect(() => {
    void listPublicTemplates().then(setPublicTemplates).catch(console.error);
    void listBookChapters().then(setBookChapters).catch(console.error);
    if (!user) return;
    void listUserTemplates(user.uid).then(setUserTemplates).catch(console.error);
  }, [user]);

  const handleSelectBookChapter = (chap: BookChapterDoc | null) => {
    if (!chap) {
      setSelectedBookChapterId(null);
      setSourceContent('');
      return;
    }
    setSelectedBookChapterId(chap.id);
    setClassName(chap.className);
    setSubject(chap.subject);
    setTopic(chap.chapterName);
    if (chap.language) setLanguage(chap.language);
    setSourceContent(chap.content.slice(0, 15000));
  };

  // Deduplicate user + admin-published public + built-in templates
  const seenIds = new Set<string>();
  const allTemplates: SlideTemplate[] = [];
  for (const tpl of [...userTemplates, ...publicTemplates, ...BUILTIN_TEMPLATES]) {
    if (!seenIds.has(tpl.id)) {
      seenIds.add(tpl.id);
      allTemplates.push(tpl);
    }
  }

  const selectedTemplate =
    allTemplates.find((t) => t.id === selectedTemplateId) || allTemplates[0] || BUILTIN_TEMPLATES[0];

  const estimatedCost = estimatePresentationCredits(slideCount, platformConfig.creditCosts);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError('');
    if ((profile?.credits ?? 0) < estimatedCost) {
      setError(`Credits kam hain. Zaroorat: ${estimatedCost}, Balance: ${profile?.credits ?? 0}.`);
      return;
    }

    setGenerating(true);
    try {
      const res = await authFetch('/api/ai/generate-presentation', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey: `pres-${Date.now()}`,
          topic,
          className,
          subject,
          language,
          slideCount,
          audience,
          depth,
          includeQuizSlides,
          sourceContent: sourceContent.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Presentation generation failed.');

      await spendCredits(data.creditCost || estimatedCost, 'generate_presentation', topic);

      const canonicalSlides = buildSlidesFromSpecs(
        (data.slides || []) as StructuredSlideSpec[],
        selectedTemplate,
        {
          subject,
          className,
          chapter: topic,
          instituteName: instituteName.trim() || profile?.institution || 'VidyaDeck Coaching',
          teacherName: teacherName.trim() || profile?.displayName || 'Teacher',
          footerText: footerText.trim() || 'Best Concept · Easy Tricks · Top Result',
        },
      );

      const presId = await createPresentation(user.uid, {
        title: data.title || `${className} ${subject}: ${topic}`,
        subject,
        className,
        language,
        templateId: selectedTemplate.id,
        aspectRatio,
        slideCount: canonicalSlides.length,
        slides: canonicalSlides,
        status: 'draft',
      });

      await createNotification(
        user.uid,
        'Slides Ready!',
        `"${data.title || topic}" (${canonicalSlides.length} slides) taiyaar hain.`,
        'generation',
      );
      navigate(`/editor/${presId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate presentation.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <AppShell title="Slides Banao (AI)">
      <div className="grid lg:grid-cols-12 gap-7 items-start">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 p-5 sm:p-6 bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 rounded-2xl space-y-4 shadow-2xs"
        >
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Step 1: Topic & Coaching Details
          </h2>
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <BookChapterPicker
            chapters={bookChapters}
            selectedChapterId={selectedBookChapterId}
            onSelectChapter={handleSelectBookChapter}
          />

          <div>
            <label className="block text-xs font-semibold mb-1">Chapter / Topic ka Naam</label>
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder='e.g. "Class 10 Science Light" ya "Trigonometry"'
              className="w-full px-3.5 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Class</label>
              <select
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                {CLASS_LEVELS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Subject (Vishay)</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-2.5 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                <option value="Hindi">Hindi (हिन्दी)</option>
                <option value="English">English</option>
                <option value="Hinglish">Hinglish</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Slides</label>
              <input
                type="number"
                min={4}
                max={25}
                value={slideCount}
                onChange={(e) => setSlideCount(Math.max(4, Math.min(25, Number(e.target.value))))}
                className="w-full px-2.5 py-2 text-sm font-mono bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Size</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                className="w-full px-2.5 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                <option value="16:9">16:9 Board</option>
                <option value="4:3">4:3 Classic</option>
                <option value="A4">A4 Print</option>
              </select>
            </div>
          </div>

          {/* Coaching Branding Details (auto-fills Coaching Board & Custom Templates) */}
          <div className="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 space-y-2.5">
            <p className="text-xs font-bold text-amber-900 dark:text-amber-300">
              Apni Coaching ka Naam (Optional)
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={instituteName}
                onChange={(e) => setInstituteName(e.target.value)}
                placeholder="Coaching / School Name"
                className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-amber-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="text"
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="Teacher Name (e.g. Sharma Sir)"
                className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-amber-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <input
              type="text"
              value={footerText}
              onChange={(e) => setFooterText(e.target.value)}
              placeholder="Address / Mobile No. (Footer me dikhega)"
              className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-amber-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Kiske Liye</label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                <option value="Students">School / Board Students</option>
                <option value="Coaching Aspirants">Coaching / Competitive Exam</option>
                <option value="Teachers">Teachers / Trainers</option>
                <option value="Business Executives">Business</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Depth</label>
              <select
                value={depth}
                onChange={(e) => setDepth(e.target.value as 'Overview' | 'Standard' | 'Detailed')}
                className="w-full px-3 py-2 text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                <option value="Overview">Short Notes</option>
                <option value="Standard">Standard</option>
                <option value="Detailed">Full Detailed</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={includeQuizSlides}
              onChange={(e) => setIncludeQuizSlides(e.target.checked)}
            />
            Practice MCQ slides bhi add karo
          </label>

          <div>
            <label className="block text-xs font-semibold mb-1">Apne Notes Paste Karo (Optional)</label>
            <textarea
              rows={2}
              value={sourceContent}
              onChange={(e) => setSourceContent(e.target.value)}
              placeholder="Book ke points ya questions yahan paste kar sakte hain..."
              className="w-full px-3 py-2 text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500">Cost</span>
            <span className="font-mono font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
              {estimatedCost} cr (Bal: {profile?.credits ?? 0})
            </span>
          </div>

          <button
            type="submit"
            disabled={generating}
            className="w-full py-3 text-sm font-bold text-white bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:opacity-95 disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 shadow-sm"
          >
            <Presentation className="w-4 h-4" />
            {generating ? 'Slides Ban Rahi Hain...' : 'Slides Banao'}
          </button>
        </form>

        {/* Step 2: Template Selector + Upload Example Slide Shortcut */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">Step 2: Template Chuno</h2>
            <Link
              to="/template-studio"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-fuchsia-600 hover:opacity-95 rounded-xl shadow-xs"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              Example Slide Photo se Naya Template Banao
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {allTemplates.map((tpl) => {
              const selected = tpl.id === selectedTemplate.id;
              const isCoachingMcq = tpl.layouts.some((l) => l.layoutType === 'mcq');
              const previewSlide = buildSlidesFromSpecs(
                [
                  isCoachingMcq
                    ? {
                        layoutType: 'mcq',
                        title: tpl.name,
                        question: '1. यदि किसी संख्या का दशमलव रूप अनंत और गैर-आवर्ती है, तो वह संख्या होगी?',
                        options: ['परिमेय', 'अपरिमेय', 'अभाज्य', 'संयुक्त'],
                        answer: '(B) अपरिमेय',
                      }
                    : { layoutType: 'title', title: tpl.name, subtitle: tpl.category },
                ],
                tpl,
                {
                  subject: subject || tpl.domain,
                  className: className || 'Class 10',
                  chapter: topic || tpl.category,
                  instituteName: instituteName || profile?.institution || 'VIDYARTHI COACHING',
                  teacherName: teacherName || profile?.displayName || 'TEACHER',
                  footerText: footerText || 'Easy Tricks · Best Concept',
                },
              )[0];
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelectedTemplateId(tpl.id)}
                  className={`text-left rounded-2xl overflow-hidden border transition-all bg-white dark:bg-slate-900 ${
                    selected
                      ? 'border-amber-500 ring-2 ring-amber-500/30 shadow-md'
                      : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                  }`}
                >
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                    <SlideCanvasPreview slide={previewSlide} aspectRatio="16:9" className="rounded-lg" />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                        {tpl.ownerId === user?.uid
                          ? 'My Template'
                          : tpl.ownerId !== 'system'
                            ? 'Featured Template'
                            : tpl.category}
                      </p>
                      <p className="text-sm font-bold mt-0.5 truncate">{tpl.name}</p>
                    </div>
                    {selected && (
                      <span className="text-[11px] font-bold text-amber-600 shrink-0">Selected ✓</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
