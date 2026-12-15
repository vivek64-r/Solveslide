import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { SlideCanvasPreview } from './SlideCanvasPreview.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import {
  BUILTIN_TEMPLATES,
  DEFAULT_GREEN_BOARD_STYLE,
  TEMPLATE_CATEGORIES,
  buildBrandedCoachingLayouts,
  type CoachingBoardStyleConfig,
} from '../data/templates.ts';
import { buildSlidesFromSpecs } from '../lib/layoutEngine.ts';
import {
  adminWriteAuditLog,
  deleteUserTemplate,
  listPublicTemplates,
  saveUserTemplate,
} from '../lib/firestoreService.ts';
import type { AspectRatio, SlideTemplate } from '../types/canonical.ts';

export function AdminAiTemplateManager({ onNotify }: { onNotify: (msg: string) => void }) {
  const { user } = useAuth();
  const [publicTemplates, setPublicTemplates] = useState<SlideTemplate[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const [name, setName] = useState('Coaching Green Board');
  const [category, setCategory] = useState('MCQ presentation');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [boardStyle, setBoardStyle] = useState<CoachingBoardStyleConfig>({
    ...DEFAULT_GREEN_BOARD_STYLE,
    instituteName: '{{institute_name}}',
    teacherName: 'BY:- {{teacher_name}}',
    footerText: '{{footer_text}}',
  });

  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [cloning, setCloning] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');

  const loadPublic = async () => {
    setLoadingList(true);
    try {
      const rows = await listPublicTemplates();
      setPublicTemplates(rows);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void loadPublic();
  }, []);

  const built = buildBrandedCoachingLayouts(boardStyle);

  const previewSlide = buildSlidesFromSpecs(
    [
      {
        layoutType: 'mcq',
        title: 'प्र. 1',
        question: '1. यदि किसी संख्या का दशमलव रूप अनंत और गैर-आवर्ती है, तो वह संख्या होगी?',
        options: ['परिमेय', 'अपरिमेय', 'अभाज्य', 'संयुक्त'],
        answer: '(B) अपरिमेय',
      },
    ],
    {
      id: 'admin-preview',
      ownerId: user?.uid || 'admin',
      name,
      description: 'Admin cloned slide template',
      domain: 'Education',
      category,
      aspectRatio,
      isPremium: false,
      isPublic: true,
      theme: built.theme,
      layouts: built.layouts,
    },
    {
      className: 'Class 10',
      subject: 'MATH',
      chapter: 'TRIGONOMETRY',
      instituteName:
        boardStyle.instituteName && !boardStyle.instituteName.includes('{{')
          ? boardStyle.instituteName
          : 'VIDYARTHI COACHING',
      teacherName:
        boardStyle.teacherName && !boardStyle.teacherName.includes('{{')
          ? boardStyle.teacherName.replace(/^BY:-\s*/i, '')
          : 'KRISHNA SIR',
      footerText:
        boardStyle.footerText && !boardStyle.footerText.includes('{{')
          ? boardStyle.footerText
          : 'Easy Tricks | Best Concept | Mob: 9876543210',
    },
  )[0];

  const handlePhotoUpload = async (file: File) => {
    setError('');
    setPhotoPreviewUrl(URL.createObjectURL(file));
    setCloning(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await authFetch('/api/ai/clone-template-from-image', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Slide photo scan failed.');

      if (data.suggestedName) setName(data.suggestedName);
      if (data.category) setCategory(data.category);
      if (data.style) {
        setBoardStyle({
          ...DEFAULT_GREEN_BOARD_STYLE,
          ...data.style,
          // Keep dynamic placeholders so every teacher's own coaching/teacher name auto-fills!
          instituteName: '{{institute_name}}',
          teacherName: 'BY:- {{teacher_name}}',
          footerText: '{{footer_text}}',
        });
      }
      onNotify('AI ne slide photo se same-to-same design bana diya! Preview check karke Publish dabaiye.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo scan nahi ho paya.');
    } finally {
      setCloning(false);
    }
  };

  const handlePublishTemplate = async () => {
    if (!user) return;
    setError('');
    setPublishing(true);
    try {
      const id = await saveUserTemplate(user.uid, {
        name: name.trim() || 'Coaching Slide Template',
        description: `Admin AI Template (${category})`,
        domain: 'Education',
        category,
        aspectRatio,
        isPremium: false,
        isPublic: true,
        theme: built.theme,
        layouts: built.layouts,
      });
      await adminWriteAuditLog(
        user.uid,
        user.email || '',
        'PUBLISH_PUBLIC_TEMPLATE',
        `Published template "${name}" for all users`,
        id,
      );
      onNotify(`"${name}" sabhi teachers ke liye live add ho gaya!`);
      await loadPublic();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Publish failed.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDeletePublic = async (tpl: SlideTemplate) => {
    if (!user) return;
    await deleteUserTemplate(tpl.id);
    await adminWriteAuditLog(
      user.uid,
      user.email || '',
      'DELETE_PUBLIC_TEMPLATE',
      `Deleted public template "${tpl.name}"`,
      tpl.id,
    );
    setPublicTemplates((prev) => prev.filter((t) => t.id !== tpl.id));
    onNotify(`Template "${tpl.name}" delete ho gaya.`);
  };

  return (
    <div className="space-y-6">
      {/* AI Slide-Photo Template Builder */}
      <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-indigo-50 via-violet-50 to-fuchsia-50 dark:from-indigo-950/30 dark:via-violet-950/20 dark:to-fuchsia-950/20 border-2 border-indigo-200 dark:border-indigo-800 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                AI Photo-to-Template Builder (Admin Only)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                Kisi bhi slide ka photo bhejo → AI same-to-same template bana dega → 1 click me sabhi users ke liye add karo.
              </p>
            </div>
          </div>

          <label className="cursor-pointer inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:opacity-95 rounded-xl shadow-md shrink-0">
            {cloning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                AI Scan Kar Raha Hai...
              </>
            ) : (
              <>
                <ImagePlus className="w-4 h-4" />
                Slide Photo Bhejo (Upload)
              </>
            )}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={cloning}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handlePhotoUpload(f);
              }}
            />
          </label>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Controls */}
          <div className="lg:col-span-5 p-4 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 space-y-3.5">
            {photoPreviewUrl && (
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900">
                <img
                  src={photoPreviewUrl}
                  alt="Reference slide"
                  className="w-24 h-14 object-cover rounded-lg border border-indigo-200"
                />
                <div className="text-xs">
                  <p className="font-bold text-indigo-700 dark:text-indigo-300">Uploaded Photo</p>
                  <p className="text-slate-500">AI ne colors aur layout match kiya</p>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Template Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Bihar Board Green Board"
                className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
                >
                  {[...TEMPLATE_CATEGORIES.Education, ...TEMPLATE_CATEGORIES.Business].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Size</label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                  className="w-full px-2.5 py-2 text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
                >
                  <option value="16:9">16:9 Board</option>
                  <option value="4:3">4:3 Projector</option>
                  <option value="A4">A4 Print</option>
                </select>
              </div>
            </div>

            {/* Color Tweaks */}
            <div className="grid grid-cols-4 gap-2 text-[11px]">
              <div>
                <label className="block text-slate-500 mb-1">Board</label>
                <input
                  type="color"
                  value={boardStyle.backgroundColor}
                  onChange={(e) => setBoardStyle({ ...boardStyle, backgroundColor: e.target.value })}
                  className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Header</label>
                <input
                  type="color"
                  value={boardStyle.headerBgColor}
                  onChange={(e) => setBoardStyle({ ...boardStyle, headerBgColor: e.target.value })}
                  className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Badge</label>
                <input
                  type="color"
                  value={boardStyle.classPillBg}
                  onChange={(e) =>
                    setBoardStyle({
                      ...boardStyle,
                      classPillBg: e.target.value,
                      chapterPillBg: e.target.value,
                    })
                  }
                  className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Options</label>
                <input
                  type="color"
                  value={boardStyle.optionColor}
                  onChange={(e) => setBoardStyle({ ...boardStyle, optionColor: e.target.value })}
                  className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
              <button
                type="button"
                onClick={() =>
                  setBoardStyle({
                    ...boardStyle,
                    optionStyle: boardStyle.optionStyle === 'inline' ? 'grid' : 'inline',
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold border border-amber-200 dark:border-amber-800"
              >
                Options: {boardStyle.optionStyle === 'inline' ? '1 Line' : '4 Boxes'}
              </button>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={boardStyle.hasTopHeader}
                  onChange={(e) => setBoardStyle({ ...boardStyle, hasTopHeader: e.target.checked })}
                />
                Header
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={boardStyle.hasTeacherRibbon}
                  onChange={(e) => setBoardStyle({ ...boardStyle, hasTeacherRibbon: e.target.checked })}
                />
                Teacher Tag
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={boardStyle.hasFooterBar}
                  onChange={(e) => setBoardStyle({ ...boardStyle, hasFooterBar: e.target.checked })}
                />
                Footer
              </label>
            </div>

            <button
              type="button"
              disabled={publishing}
              onClick={() => void handlePublishTemplate()}
              className="w-full py-3 text-sm font-bold text-white bg-gradient-to-r from-emerald-500 via-teal-600 to-cyan-600 hover:opacity-95 disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 shadow-sm"
            >
              {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
              {publishing ? 'Publishing...' : 'Add & Publish for All Users'}
            </button>
          </div>

          {/* Live Preview */}
          <div className="lg:col-span-7 p-4 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                Live Preview (Har user ko aisa dikhega)
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" /> Auto-fills Teacher Name
              </span>
            </div>
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
              <SlideCanvasPreview slide={previewSlide} aspectRatio={aspectRatio} />
            </div>
          </div>
        </div>
      </div>

      {/* Admin-Published Public Templates */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold">
            Admin Published Templates ({publicTemplates.length})
          </h3>
          {loadingList && <span className="text-xs text-slate-500">Loading...</span>}
        </div>
        {publicTemplates.length === 0 ? (
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            Abhi tak koi custom admin template publish nahi hua hai. Upar koi bhi slide photo bhej kar 1 click me publish karein.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {publicTemplates.map((tpl) => {
              const cardSlide = buildSlidesFromSpecs(
                [
                  {
                    layoutType: 'mcq',
                    title: tpl.name,
                    question: '1. त्रिकोणमिति में sin²θ + cos²θ का मान क्या होता है?',
                    options: ['0', '1', '2', '-1'],
                    answer: '(B) 1',
                  },
                ],
                tpl,
                {
                  className: 'Class 10',
                  subject: 'MATH',
                  chapter: 'CHAPTER 1',
                  instituteName: 'COACHING NAME',
                  teacherName: 'TEACHER',
                  footerText: 'Address | Mob. No.',
                },
              )[0];
              return (
                <div
                  key={tpl.id}
                  className="rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col"
                >
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                    <SlideCanvasPreview slide={cardSlide} aspectRatio="16:9" className="rounded-lg" />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{tpl.name}</p>
                      <p className="text-[11px] text-emerald-600 font-semibold">Live for All Users · {tpl.category}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeletePublic(tpl)}
                      className="p-2 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                      title="Delete template"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Built-in System Templates */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-bold">
          Built-in System Templates ({BUILTIN_TEMPLATES.length})
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Template</th>
              <th className="px-4 py-2.5">Category</th>
              <th className="px-4 py-2.5">Layouts</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {BUILTIN_TEMPLATES.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-2.5 font-medium">{t.name}</td>
                <td className="px-4 py-2.5 text-xs text-slate-500">{t.domain} · {t.category}</td>
                <td className="px-4 py-2.5 font-mono text-xs">{t.layouts.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
