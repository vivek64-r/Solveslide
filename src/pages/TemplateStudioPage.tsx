import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  Globe,
  ImagePlus,
  Loader2,
  Palette,
  Plus,
  Save,
  Sparkles,
  Square,
  Trash2,
  Type,
} from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { SlideCanvasPreview } from '../components/SlideCanvasPreview.tsx';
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
import { saveUserTemplate } from '../lib/firestoreService.ts';
import type {
  AspectRatio,
  CanvasElement,
  SlideLayoutType,
  TemplateLayoutBlueprint,
  TemplateTheme,
} from '../types/canonical.ts';

const PLACEHOLDER_TOKENS = [
  '{{title}}',
  '{{class}}',
  '{{subject}}',
  '{{chapter}}',
  '{{question}}',
  '{{options_inline}}',
  '{{option_a}}',
  '{{option_b}}',
  '{{option_c}}',
  '{{option_d}}',
  '{{answer}}',
  '{{explanation}}',
  '{{body}}',
  '{{institute_name}}',
  '{{teacher_name}}',
  '{{footer_text}}',
];

const QUICK_BOARD_PRESETS: Array<{ label: string; color: string; style: Partial<CoachingBoardStyleConfig> }> = [
  {
    label: 'Green Board',
    color: '#14532D',
    style: {
      backgroundColor: '#14532D',
      headerBgColor: '#0A0F0D',
      headerTextColor: '#FDE047',
      classPillBg: '#E11D9A',
      classPillText: '#FEF08A',
      chapterPillBg: '#E11D9A',
      chapterPillText: '#FEF08A',
      questionColor: '#FFFFFF',
      optionColor: '#FACC15',
      optionBoxBg: '#166534',
      answerColor: '#86EFAC',
      teacherRibbonBg: '#B91C1C',
      teacherRibbonText: '#FFFFFF',
      footerBgColor: '#0A0F0D',
      footerTextColor: '#FDE047',
    },
  },
  {
    label: 'Smart Blue',
    color: '#0F172A',
    style: {
      backgroundColor: '#0F172A',
      headerBgColor: '#1E3A8A',
      headerTextColor: '#FFFFFF',
      classPillBg: '#F59E0B',
      classPillText: '#0F172A',
      chapterPillBg: '#06B6D4',
      chapterPillText: '#0F172A',
      questionColor: '#FFFFFF',
      optionColor: '#38BDF8',
      optionBoxBg: '#1E293B',
      answerColor: '#4ADE80',
      teacherRibbonBg: '#E11D48',
      teacherRibbonText: '#FFFFFF',
      footerBgColor: '#1E293B',
      footerTextColor: '#FDE047',
    },
  },
  {
    label: 'White Classroom',
    color: '#FFFFFF',
    style: {
      backgroundColor: '#FFFFFF',
      headerBgColor: '#1D4ED8',
      headerTextColor: '#FFFFFF',
      classPillBg: '#FACC15',
      classPillText: '#0F172A',
      chapterPillBg: '#E0F2FE',
      chapterPillText: '#1E3A8A',
      questionColor: '#0F172A',
      optionColor: '#1E40AF',
      optionBoxBg: '#F1F5F9',
      answerColor: '#047857',
      teacherRibbonBg: '#DC2626',
      teacherRibbonText: '#FFFFFF',
      footerBgColor: '#1E293B',
      footerTextColor: '#FFFFFF',
    },
  },
  {
    label: 'Saffron Notes',
    color: '#FFFBEB',
    style: {
      backgroundColor: '#FFFBEB',
      headerBgColor: '#9A3412',
      headerTextColor: '#FEF3C7',
      classPillBg: '#F59E0B',
      classPillText: '#FFFFFF',
      chapterPillBg: '#EA580C',
      chapterPillText: '#FFFFFF',
      questionColor: '#1C1917',
      optionColor: '#9A3412',
      optionBoxBg: '#FEF3C7',
      answerColor: '#15803D',
      teacherRibbonBg: '#B91C1C',
      teacherRibbonText: '#FFFFFF',
      footerBgColor: '#431407',
      footerTextColor: '#FDE68A',
    },
  },
];

export function TemplateStudioPage() {
  const { user, profile, isAdmin } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [name, setName] = useState('Mera Coaching Green Board');
  const [description, setDescription] = useState('Coaching style template for Hindi & English slides.');
  const [domain, setDomain] = useState<'Education' | 'Business'>('Education');
  const [category, setCategory] = useState('MCQ presentation');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [publishPublic, setPublishPublic] = useState(false);

  const [boardStyle, setBoardStyle] = useState<CoachingBoardStyleConfig>({
    ...DEFAULT_GREEN_BOARD_STYLE,
    instituteName: profile?.institution || '{{institute_name}}',
    teacherName: profile?.displayName ? `BY:- ${profile.displayName.toUpperCase()}` : 'BY:- {{teacher_name}}',
  });

  const initialBuilt = buildBrandedCoachingLayouts(boardStyle);
  const [theme, setTheme] = useState<TemplateTheme>(initialBuilt.theme);
  const [layouts, setLayouts] = useState<TemplateLayoutBlueprint[]>(initialBuilt.layouts);
  const [activeLayoutIdx, setActiveLayoutIdx] = useState(0);
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [previewSample, setPreviewSample] = useState(true);

  const [examplePreviewUrl, setExamplePreviewUrl] = useState<string | null>(null);
  const [cloning, setCloning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const dupId = searchParams.get('duplicate');
    if (dupId) {
      const found = BUILTIN_TEMPLATES.find((t) => t.id === dupId);
      if (found) {
        setName(`${found.name} (Custom)`);
        setDescription(found.description);
        setDomain(found.domain);
        setCategory(found.category);
        setAspectRatio(found.aspectRatio);
        setTheme({ ...found.theme });
        setLayouts(JSON.parse(JSON.stringify(found.layouts)));
      }
    }
  }, [searchParams]);

  const applyBoardStyle = (nextStyle: CoachingBoardStyleConfig) => {
    setBoardStyle(nextStyle);
    const built = buildBrandedCoachingLayouts(nextStyle);
    setTheme(built.theme);
    setLayouts(built.layouts);
    setSelectedElId(null);
  };

  const handleExampleSlideUpload = async (file: File) => {
    setError('');
    setStatus('');
    setExamplePreviewUrl(URL.createObjectURL(file));
    setCloning(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await authFetch('/api/ai/clone-template-from-image', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Example slide scan failed.');

      if (data.suggestedName) setName(data.suggestedName);
      if (data.category) setCategory(data.category);
      if (data.style) {
        const mergedStyle: CoachingBoardStyleConfig = {
          ...DEFAULT_GREEN_BOARD_STYLE,
          ...data.style,
        };
        applyBoardStyle(mergedStyle);
        setActiveLayoutIdx(0);
      }
      setStatus('Example slide ka design copy ho gaya! Niche naam/color check karke Save kar dein.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Slide photo read nahi ho payi.');
    } finally {
      setCloning(false);
    }
  };

  const currentLayout = layouts[activeLayoutIdx] || layouts[0];
  const selectedEl = currentLayout?.elements.find((e) => e.id === selectedElId) || null;

  const updateCurrentLayout = (updater: (l: TemplateLayoutBlueprint) => TemplateLayoutBlueprint) => {
    setLayouts((prev) => prev.map((l, idx) => (idx === activeLayoutIdx ? updater(l) : l)));
  };

  const addPlaceholder = (token: string) => {
    const el: CanvasElement = {
      id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'text',
      x: 96,
      y: 160 + (currentLayout.elements.length % 4) * 84,
      width: 800,
      height: 68,
      text: token,
      placeholderKey: token,
      fontSize: token === '{{title}}' ? 38 : 22,
      fontFamily: theme.headingFont,
      fontWeight: token === '{{title}}' ? '700' : '600',
      color: theme.textColor,
      zIndex: 6,
    };
    updateCurrentLayout((l) => ({ ...l, elements: [...l.elements, el] }));
    setSelectedElId(el.id);
    setPreviewSample(false);
  };

  const addBrandShape = () => {
    const el: CanvasElement = {
      id: `shp-${Date.now()}`,
      type: 'shape',
      shapeType: 'rounded',
      x: 84,
      y: 140,
      width: 420,
      height: 120,
      fill: theme.accentColor,
      borderRadius: 14,
      zIndex: 2,
    };
    updateCurrentLayout((l) => ({ ...l, elements: [...l.elements, el] }));
    setSelectedElId(el.id);
    setPreviewSample(false);
  };

  const addNewLayout = (layoutType: SlideLayoutType) => {
    const bp: TemplateLayoutBlueprint = {
      id: `layout-${Date.now()}`,
      name: `${layoutType.replace('_', ' ')} slide`,
      layoutType,
      backgroundColor: theme.backgroundColor,
      elements: [
        {
          id: `t-${Date.now()}`,
          type: 'text',
          x: 72,
          y: 80,
          width: 1100,
          height: 64,
          text: '{{title}}',
          placeholderKey: '{{title}}',
          fontSize: 34,
          fontFamily: theme.headingFont,
          fontWeight: '700',
          color: theme.textColor,
          zIndex: 3,
        },
      ],
    };
    setLayouts((prev) => [...prev, bp]);
    setActiveLayoutIdx(layouts.length);
  };

  const handleSaveTemplate = async () => {
    if (!user) return;
    setSaving(true);
    setStatus('');
    setError('');
    try {
      await saveUserTemplate(user.uid, {
        name: name.trim() || 'Custom Template',
        description: description.trim() || 'Custom slide design',
        domain,
        category,
        aspectRatio,
        isPremium: false,
        isPublic: isAdmin ? publishPublic : false,
        theme,
        layouts,
      });
      setStatus(
        isAdmin && publishPublic
          ? 'Template sabhi teachers ke liye live save ho gaya!'
          : 'Template save ho gaya! Ab Slide Generator me ise chunein.',
      );
      setTimeout(() => navigate('/my-templates'), 1100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  // Sample filled preview so teachers can immediately see real Hindi/English output
  const samplePreviewSlide = buildSlidesFromSpecs(
    [
      currentLayout.layoutType === 'mcq'
        ? {
            layoutType: 'mcq',
            title: 'प्र. 1',
            question: '1. यदि किसी संख्या का दशमलव रूप अनंत और गैर-आवर्ती है, तो वह किस प्रकार की संख्या होगी?',
            options: ['परिमेय', 'अपरिमेय', 'अभाज्य', 'संयुक्त'],
            answer: '(B) अपरिमेय',
            explanation: 'अनंत और गैर-आवर्ती दशमलव संख्याएँ अपरिमेय (Irrational) होती हैं।',
          }
        : currentLayout.layoutType === 'title'
          ? {
              layoutType: 'title',
              title: 'त्रिकोणमिति (Trigonometry)',
              subtitle: 'महत्वपूर्ण प्रश्न एवं ट्रिक्स',
            }
          : {
              layoutType: currentLayout.layoutType,
              title: 'मुख्य सूत्र (Key Formulas)',
              body: '• sin²θ + cos²θ = 1\n• 1 + tan²θ = sec²θ\n• 1 + cot²θ = cosec²θ',
              leftColumn: '• अवतल दर्पण: वास्तविक प्रतिबिंब\n• फोकस दूरी ऋणात्मक',
              rightColumn: '• उत्तल दर्पण: आभासी प्रतिबिंब\n• फोकस दूरी धनात्मक',
            },
    ],
    {
      id: 'preview-tpl',
      ownerId: user?.uid || 'preview',
      name,
      description,
      domain,
      category,
      aspectRatio,
      isPremium: false,
      isPublic: false,
      theme,
      layouts: [currentLayout],
    },
    {
      className: 'Class 10',
      subject: 'MATH',
      chapter: 'TRIGONOMETRY',
      instituteName:
        boardStyle.instituteName && !boardStyle.instituteName.includes('{{')
          ? boardStyle.instituteName
          : profile?.institution || 'VIDYARTHI COACHING',
      teacherName:
        boardStyle.teacherName && !boardStyle.teacherName.includes('{{')
          ? boardStyle.teacherName.replace(/^BY:-\s*/i, '')
          : profile?.displayName || 'SHARMA SIR',
      footerText:
        boardStyle.footerText && !boardStyle.footerText.includes('{{')
          ? boardStyle.footerText
          : 'Easy Tricks | Best Concept | Mob: 9876543210',
    },
  )[0];

  return (
    <AppShell
      title="Template Studio (Apna Design Banao)"
      actions={
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSaveTemplate()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-rose-500 via-pink-600 to-fuchsia-600 hover:opacity-95 disabled:opacity-60 rounded-xl shadow-xs"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : isAdmin && publishPublic ? 'Publish for All' : 'Save Template'}
        </button>
      }
    >
      <div className="space-y-6">
        {status && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{status}</span>
          </div>
        )}
        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {/* STEP 1: Upload Example Slide Photo -> AI Auto-Clones Design */}
        <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-indigo-50 via-violet-50 to-rose-50 dark:from-indigo-950/30 dark:via-violet-950/20 dark:to-rose-950/20 border-2 border-dashed border-indigo-300 dark:border-indigo-700">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Example Slide Photo Daalo → AI Vaisa Hi Template Bana Dega!
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                  Apni purani coaching slide ka screenshot upload karo (JPG/PNG). AI uska color, board, header aur footer copy karke template bana dega.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {examplePreviewUrl && (
                <img
                  src={examplePreviewUrl}
                  alt="Uploaded example slide"
                  className="w-24 h-14 object-cover rounded-lg border border-indigo-200 shadow-xs"
                />
              )}
              <label className="cursor-pointer inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:opacity-95 rounded-xl shadow-md">
                {cloning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Scanning Slide...
                  </>
                ) : (
                  <>
                    <ImagePlus className="w-4 h-4" />
                    Upload Example Slide
                  </>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={cloning}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleExampleSlideUpload(f);
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        {/* STEP 2: Simple Coaching Branding & Quick Colors */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left: Super Easy Teacher Controls */}
          <div className="lg:col-span-5 space-y-5">
            <div className="p-5 bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 rounded-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold flex items-center gap-2">
                  <Palette className="w-4 h-4 text-rose-500" />
                  1. Coaching / Slide Details
                </h3>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Template ka Naam
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Krishna Sir Green Board"
                  className="w-full px-3.5 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Coaching / School Name
                  </label>
                  <input
                    type="text"
                    value={boardStyle.instituteName}
                    onChange={(e) =>
                      applyBoardStyle({ ...boardStyle, instituteName: e.target.value })
                    }
                    placeholder="VIDYARTHI COACHING"
                    className="w-full px-3 py-2 text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Teacher Name Badge
                  </label>
                  <input
                    type="text"
                    value={boardStyle.teacherName}
                    onChange={(e) =>
                      applyBoardStyle({ ...boardStyle, teacherName: e.target.value })
                    }
                    placeholder="BY:- KRISHNA SIR"
                    className="w-full px-3 py-2 text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Bottom Footer (Address / Mobile No.)
                </label>
                <input
                  type="text"
                  value={boardStyle.footerText}
                  onChange={(e) =>
                    applyBoardStyle({ ...boardStyle, footerText: e.target.value })
                  }
                  placeholder="Location: Main Road | Mob: 9876543210"
                  className="w-full px-3 py-2 text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
                />
              </div>

              {/* 1-Click Color Board Presets */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                  Ready Board Colors (1-Click)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {QUICK_BOARD_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyBoardStyle({ ...boardStyle, ...preset.style })}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-xs font-semibold text-left transition-colors"
                    >
                      <span
                        className="w-5 h-5 rounded-md border border-slate-300 shrink-0"
                        style={{ backgroundColor: preset.color }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Colors */}
              <div className="grid grid-cols-4 gap-2 pt-1 text-[11px]">
                <div>
                  <label className="block text-slate-500 mb-1">Board</label>
                  <input
                    type="color"
                    value={boardStyle.backgroundColor}
                    onChange={(e) => applyBoardStyle({ ...boardStyle, backgroundColor: e.target.value })}
                    className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Badge</label>
                  <input
                    type="color"
                    value={boardStyle.classPillBg}
                    onChange={(e) =>
                      applyBoardStyle({
                        ...boardStyle,
                        classPillBg: e.target.value,
                        chapterPillBg: e.target.value,
                      })
                    }
                    className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Question</label>
                  <input
                    type="color"
                    value={boardStyle.questionColor}
                    onChange={(e) => applyBoardStyle({ ...boardStyle, questionColor: e.target.value })}
                    className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Options</label>
                  <input
                    type="color"
                    value={boardStyle.optionColor}
                    onChange={(e) => applyBoardStyle({ ...boardStyle, optionColor: e.target.value })}
                    className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                  />
                </div>
              </div>

              {/* Option Style & Bar Toggles */}
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    applyBoardStyle({
                      ...boardStyle,
                      optionStyle: boardStyle.optionStyle === 'inline' ? 'grid' : 'inline',
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold border border-amber-200 dark:border-amber-800"
                >
                  Options: {boardStyle.optionStyle === 'inline' ? '1 Line (A)(B)(C)(D)' : '4 Boxes'}
                </button>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={boardStyle.hasTopHeader}
                    onChange={(e) => applyBoardStyle({ ...boardStyle, hasTopHeader: e.target.checked })}
                  />
                  Top Header
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={boardStyle.hasTeacherRibbon}
                    onChange={(e) => applyBoardStyle({ ...boardStyle, hasTeacherRibbon: e.target.checked })}
                  />
                  Teacher Tag
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={boardStyle.hasFooterBar}
                    onChange={(e) => applyBoardStyle({ ...boardStyle, hasFooterBar: e.target.checked })}
                  />
                  Footer
                </label>
              </div>

              {/* Admin Global Publish Toggle */}
              {isAdmin && (
                <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 cursor-pointer">
                  <div className="flex items-center gap-2.5">
                    <Globe className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                        Sabhi Users ke liye Public karo (Admin)
                      </p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                        On karne par har teacher is template se slide bana sakega
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={publishPublic}
                    onChange={(e) => setPublishPublic(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Category</label>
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
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Size</label>
                  <select
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                    className="w-full px-2.5 py-2 text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
                  >
                    <option value="16:9">16:9 Screen / Smartboard</option>
                    <option value="4:3">4:3 Projector</option>
                    <option value="A4">A4 Print</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live Preview + Layout Switcher + Element Fine-Tuning */}
          <div className="lg:col-span-7 space-y-4">
            <div className="p-4 sm:p-5 bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 rounded-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {layouts.map((l, idx) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => {
                        setActiveLayoutIdx(idx);
                        setSelectedElId(null);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                        idx === activeLayoutIdx
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50'
                      }`}
                    >
                      {l.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => addNewLayout('content')}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPreviewSample((p) => !p);
                    setSelectedElId(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    previewSample
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                      : 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  {previewSample ? 'Sample Preview (On)' : 'Edit Boxes Mode'}
                </button>
              </div>

              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
                <SlideCanvasPreview
                  slide={
                    previewSample
                      ? samplePreviewSlide
                      : {
                          id: currentLayout.id,
                          layoutType: currentLayout.layoutType,
                          title: currentLayout.name,
                          backgroundColor: currentLayout.backgroundColor,
                          backgroundGradient: currentLayout.backgroundGradient,
                          elements: currentLayout.elements,
                        }
                  }
                  aspectRatio={aspectRatio}
                  interactive={!previewSample}
                  selectedElementId={selectedElId}
                  onSelectElement={setSelectedElId}
                />
              </div>

              {/* Advanced Box Editor (shown when in Edit Boxes mode) */}
              {!previewSample && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 mr-1">Add Tag:</span>
                    {PLACEHOLDER_TOKENS.slice(0, 10).map((tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() => addPlaceholder(tok)}
                        className="px-2 py-1 text-[11px] font-mono rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-950/50 text-slate-700 dark:text-slate-200"
                      >
                        {tok}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={addBrandShape}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 inline-flex items-center gap-1"
                    >
                      <Square className="w-3 h-3" /> Box
                    </button>
                  </div>

                  {selectedEl && (
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold flex items-center gap-1.5">
                          <Type className="w-3.5 h-3.5 text-indigo-600" /> Selected Element
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            updateCurrentLayout((l) => ({
                              ...l,
                              elements: l.elements.filter((e) => e.id !== selectedEl.id),
                            }));
                            setSelectedElId(null);
                          }}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {selectedEl.type === 'text' && (
                        <div className="grid sm:grid-cols-4 gap-2">
                          <input
                            type="text"
                            value={selectedEl.text || ''}
                            onChange={(e) =>
                              updateCurrentLayout((l) => ({
                                ...l,
                                elements: l.elements.map((el) =>
                                  el.id === selectedEl.id ? { ...el, text: e.target.value } : el,
                                ),
                              }))
                            }
                            className="sm:col-span-2 px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                          />
                          <input
                            type="number"
                            value={selectedEl.fontSize || 22}
                            onChange={(e) =>
                              updateCurrentLayout((l) => ({
                                ...l,
                                elements: l.elements.map((el) =>
                                  el.id === selectedEl.id ? { ...el, fontSize: Number(e.target.value) } : el,
                                ),
                              }))
                            }
                            className="px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                          />
                          <input
                            type="color"
                            value={selectedEl.color || '#FFFFFF'}
                            onChange={(e) =>
                              updateCurrentLayout((l) => ({
                                ...l,
                                elements: l.elements.map((el) =>
                                  el.id === selectedEl.id ? { ...el, color: e.target.value } : el,
                                ),
                              }))
                            }
                            className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
