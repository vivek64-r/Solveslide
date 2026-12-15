import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Download,
  FileQuestion,
  Palette,
  Presentation,
  Sparkles,
  Upload,
} from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { SlideCanvasPreview } from '../components/SlideCanvasPreview.tsx';
import { BUILTIN_TEMPLATES } from '../data/templates.ts';
import { buildSlidesFromSpecs } from '../lib/layoutEngine.ts';
import { useAuth } from '../contexts/AuthContext.tsx';

const DEMO_SLIDE_SPECS = {
  hindi: [
    {
      layoutType: 'mcq' as const,
      title: 'कक्षा 10 विज्ञान · प्रकाश',
      question: 'अवतल दर्पण के फोकस पर रखी वस्तु का प्रतिबिंब कहाँ बनता है?',
      options: ['अनंत पर (At Infinity)', 'वक्रता केंद्र पर', 'ध्रुव और फोकस के बीच', 'दर्पण के पीछे'],
      answer: 'A. अनंत पर (At Infinity)',
      explanation: 'मुख्य फोकस (F) पर रखी वस्तु का प्रतिबिंब अनंत पर बनता है।',
    },
  ],
  english: [
    {
      layoutType: 'mcq' as const,
      title: 'Class 10 Science · Light',
      question: 'Where is the image formed when an object is placed at the focus of a concave mirror?',
      options: ['At infinity', 'At the center of curvature', 'Between pole and focus', 'Behind the mirror'],
      answer: 'A. At infinity',
      explanation: 'Reflected rays become parallel, forming a real image at infinity.',
    },
  ],
  business: [
    {
      layoutType: 'comparison' as const,
      title: 'Q3 Growth Overview',
      leftColumn: 'Metro Schools\n• 42 campuses\n• +31% YoY growth\n• 94% weekly usage',
      rightColumn: 'Coaching Networks\n• 118 academies\n• Hindi + English decks\n• 3.4x faster papers',
    },
  ],
};

const FEATURES = [
  {
    title: 'Slides Banao',
    desc: 'Green Board ya modern slides — PPTX & PDF download.',
    icon: Presentation,
    iconBg: 'bg-amber-500 text-white',
    cardBg: 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-900/50',
  },
  {
    title: 'Question Paper Banao',
    desc: 'MCQ, Subjective paper aur Answer Key 1 click me.',
    icon: FileQuestion,
    iconBg: 'bg-emerald-500 text-white',
    cardBg: 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-900/50',
  },
  {
    title: 'Book Photo se Questions',
    desc: 'Kitab ya notes ki photo kheench kar sawal banao.',
    icon: Upload,
    iconBg: 'bg-sky-500 text-white',
    cardBg: 'bg-sky-50/70 dark:bg-sky-950/20 border-sky-200/80 dark:border-sky-900/50',
  },
  {
    title: 'Apna Slide Template',
    desc: 'Apni slide ki photo daalo — AI vaisa hi bana dega.',
    icon: Palette,
    iconBg: 'bg-rose-500 text-white',
    cardBg: 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200/80 dark:border-rose-900/50',
  },
];

export function LandingPage() {
  const { platformConfig } = useAuth();
  const [demoTab, setDemoTab] = useState<'hindi' | 'english' | 'business'>('hindi');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');

  const demoTemplate =
    demoTab === 'business'
      ? BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-startup-pitch') || BUILTIN_TEMPLATES[0]
      : demoTab === 'hindi'
        ? BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-coaching-greenboard') || BUILTIN_TEMPLATES[0]
        : BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-mcq-quiz-master') || BUILTIN_TEMPLATES[0];

  const demoSlide = buildSlidesFromSpecs(DEMO_SLIDE_SPECS[demoTab], demoTemplate, {
    subject: demoTab === 'business' ? 'Strategy' : 'SCIENCE',
    className: demoTab === 'business' ? 'Business' : 'Class 10',
    chapter: demoTab === 'hindi' ? 'प्रकाश (LIGHT)' : 'LIGHT',
    instituteName: 'VIDYARTHI COACHING',
    teacherName: 'SHARMA SIR',
    footerText: 'Easy Tricks | Best Concept | Top Result · Mob: 9876543210',
  })[0];

  return (
    <PublicLayout>
      {/* 1. Clean Colorful Hero for Semi-Urban Teachers */}
      <section className="relative overflow-hidden border-b border-indigo-100 dark:border-slate-800 bg-gradient-to-br from-indigo-50/90 via-white to-rose-50/80 dark:from-slate-950 dark:via-indigo-950/20 dark:to-fuchsia-950/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <h1
                className="font-display font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]"
                style={{ fontSize: 'clamp(2.1rem, 4vw, 3.5rem)', textWrap: 'balance' }}
              >
                Teachers ke liye{' '}
                <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
                  Slides & Question Paper
                </span>{' '}
                2 Minute Me!
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-lg">
                Hindi, English ya Hinglish me topic likho, apni coaching ka template chuno, aur PPTX / PDF download karo.
              </p>

              <div className="flex flex-wrap items-center gap-3.5">
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:opacity-95 rounded-xl shadow-md shadow-indigo-500/20 transition-opacity whitespace-nowrap"
                >
                  Free Shuru Karein
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/templates"
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-indigo-700 dark:text-indigo-300 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap"
                >
                  Templates Dekhein
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-2xl overflow-hidden border-2 border-white dark:border-slate-800 shadow-xl shadow-indigo-500/10 bg-white dark:bg-slate-900">
                <img
                  src="/src/assets/images/hero_classroom_studio_1797243186760.jpg"
                  alt="VidyaDeck slides and questions workspace"
                  referrerPolicy="no-referrer"
                  className="w-full h-[300px] sm:h-[360px] object-cover"
                />
              </div>
            </div>
          </div>

          {/* 3 Easy Steps for Teachers */}
          <div className="mt-12 grid sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-white/95 dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 flex items-center gap-3.5">
              <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-mono font-bold flex items-center justify-center shrink-0">1</span>
              <div>
                <p className="text-sm font-bold">Topic ya Photo Daalo</p>
                <p className="text-xs text-slate-500">Hindi / English me likho</p>
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white/95 dark:bg-slate-900 border border-amber-100 dark:border-slate-800 flex items-center gap-3.5">
              <span className="w-9 h-9 rounded-xl bg-amber-500 text-white font-mono font-bold flex items-center justify-center shrink-0">2</span>
              <div>
                <p className="text-sm font-bold">Apna Template Chuno</p>
                <p className="text-xs text-slate-500">Green Board ya apna design</p>
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white/95 dark:bg-slate-900 border border-emerald-100 dark:border-slate-800 flex items-center gap-3.5">
              <span className="w-9 h-9 rounded-xl bg-emerald-500 text-white font-mono font-bold flex items-center justify-center shrink-0">3</span>
              <div>
                <p className="text-sm font-bold">Edit & Download</p>
                <p className="text-xs text-slate-500">Editable PPTX & PDF</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Live Slide Preview */}
      <section className="py-16 bg-white dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Live Slide Preview
            </h2>

            <div className="inline-flex p-1 bg-indigo-50 dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-slate-800 self-start">
              {[
                { id: 'hindi', label: 'Hindi MCQ' },
                { id: 'english', label: 'English' },
                { id: 'business', label: 'Business' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDemoTab(tab.id as 'hindi' | 'english' | 'business')}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                    demoTab === tab.id
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-indigo-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 p-3 rounded-2xl bg-gradient-to-br from-indigo-100/70 via-violet-50 to-amber-100/70 dark:from-slate-900 dark:to-slate-900 border border-indigo-200/70 dark:border-slate-800">
              <SlideCanvasPreview slide={demoSlide} aspectRatio="16:9" className="rounded-xl shadow-sm" />
            </div>

            <div className="lg:col-span-4 p-6 rounded-2xl bg-gradient-to-br from-violet-50 to-fuchsia-50/70 dark:from-slate-900 dark:to-slate-900 border border-violet-200/70 dark:border-slate-800 space-y-4">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-bold">Just Type What You Need</h3>
              <p className="text-sm font-mono bg-white dark:bg-slate-950 border border-violet-200 dark:border-slate-800 rounded-xl p-3.5 text-slate-800 dark:text-slate-200">
                {demoTab === 'hindi'
                  ? '"Class 10 Science Light chapter se 20 Hindi MCQ slides banao"'
                  : demoTab === 'english'
                    ? '"Generate 20 Class 10 Light MCQs with solutions"'
                    : '"Build a 10-slide Q3 Growth review deck"'}
              </p>
              <Link
                to="/ai-chat"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:opacity-95 rounded-xl transition-opacity"
              >
                Open AI Chat
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Colorful Feature Cards */}
      <section className="py-16 bg-[#FAF9FF] dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight mb-8">
            Core Tools
          </h2>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className={`p-6 rounded-2xl border ${f.cardBg} transition-transform hover:-translate-y-0.5`}>
                  <div className={`w-10 h-10 rounded-xl ${f.iconBg} flex items-center justify-center mb-4 shadow-sm`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">{f.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Templates Preview */}
      <section className="py-16 bg-white dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4 mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">Templates</h2>
            <Link
              to="/templates"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              View all ({BUILTIN_TEMPLATES.length})
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {BUILTIN_TEMPLATES.slice(0, 6).map((tpl) => {
              const previewSlide = buildSlidesFromSpecs(
                [{ layoutType: 'title', title: tpl.name, subtitle: tpl.category }],
                tpl,
                { subject: tpl.category, className: tpl.domain },
              )[0];
              return (
                <Link
                  key={tpl.id}
                  to={`/presentation-generator?template=${tpl.id}`}
                  className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 rounded-2xl overflow-hidden transition-all shadow-2xs hover:shadow-md"
                >
                  <div className="p-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800">
                    <SlideCanvasPreview slide={previewSlide} aspectRatio="16:9" className="rounded-lg" />
                  </div>
                  <div className="p-4 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                        {tpl.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">{tpl.category}</p>
                    </div>
                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform shrink-0">
                      Use →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Pricing */}
      <section className="py-16 bg-[#FAF9FF] dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">Simple Pricing</h2>
            <div className="inline-flex p-1 bg-indigo-50 dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-slate-800 self-start">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  billingCycle === 'monthly'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  billingCycle === 'annual'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Annual (Save 17%)
              </button>
            </div>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
            {platformConfig.plans.map((plan) => {
              const price =
                billingCycle === 'annual'
                  ? Math.round(plan.annualPriceInr / 12)
                  : plan.monthlyPriceInr;
              const isPro = plan.id === 'pro';
              return (
                <div
                  key={plan.id}
                  className={`p-6 rounded-2xl border flex flex-col ${
                    isPro
                      ? 'bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white border-transparent shadow-lg shadow-indigo-500/20'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <h3 className="font-display text-lg font-bold">{plan.name}</h3>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="font-mono text-3xl font-bold tabular-nums">
                      ₹{price.toLocaleString('en-IN')}
                    </span>
                    <span className={`text-xs ${isPro ? 'text-indigo-100' : 'text-slate-500'}`}>/mo</span>
                  </div>
                  <p className={`mt-1 text-xs font-mono font-semibold ${isPro ? 'text-amber-200' : 'text-indigo-600 dark:text-indigo-400'}`}>
                    {plan.monthlyCredits.toLocaleString('en-IN')} credits/mo
                  </p>

                  <ul className="mt-5 space-y-2 text-xs flex-1">
                    {plan.features.slice(0, 4).map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${isPro ? 'text-amber-300' : 'text-emerald-500'}`} />
                        <span className={isPro ? 'text-white/90' : 'text-slate-600 dark:text-slate-300'}>
                          {feat}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <Link
                    to="/signup"
                    className={`mt-6 w-full py-2.5 text-center text-xs font-semibold rounded-xl transition-colors ${
                      isPro
                        ? 'bg-white text-indigo-700 hover:bg-indigo-50'
                        : 'bg-indigo-50 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-slate-700 text-indigo-700 dark:text-white'
                    }`}
                  >
                    {plan.monthlyPriceInr === 0 ? 'Start Free' : `Choose ${plan.name}`}
                  </Link>
                </div>
              );
            })}
          </div>

          {/* Compact Colorful Final Banner */}
          <div className="mt-14 p-8 sm:p-10 rounded-3xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white flex flex-col sm:flex-row items-center justify-between gap-6 shadow-lg shadow-indigo-500/20">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold">Start Creating for Free</h2>
              <p className="mt-1 text-sm text-indigo-100">50 free AI credits · Editable PPTX & PDF</p>
            </div>
            <Link
              to="/signup"
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold bg-white text-indigo-700 hover:bg-indigo-50 rounded-xl transition-colors shrink-0"
            >
              <Download className="w-4 h-4" />
              Create Free Account
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
