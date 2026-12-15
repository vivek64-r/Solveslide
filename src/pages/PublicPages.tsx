import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ImagePlus, Search } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { SlideCanvasPreview } from '../components/SlideCanvasPreview.tsx';
import { BUILTIN_TEMPLATES, TEMPLATE_CATEGORIES } from '../data/templates.ts';
import { buildSlidesFromSpecs } from '../lib/layoutEngine.ts';
import { useAuth } from '../contexts/AuthContext.tsx';
import { listPublicTemplates, submitContactMessage } from '../lib/firestoreService.ts';
import type { SlideTemplate } from '../types/canonical.ts';

export function FeaturesPage() {
  const modules = [
    {
      title: '01. Bilingual AI Assistant (Hindi, English & Hinglish)',
      body: 'Describe your exam paper or lesson in natural conversation. The assistant extracts class, board, subject, chapter, and count, and asks clarifying follow-ups only for missing details.',
    },
    {
      title: '02. 23 Objective & Subjective Question Formats',
      body: 'Full coverage of MCQs, Assertion-Reason, Match the Following, Statement-based, Numericals, Derivations, Case-Study, and Differentiate questions with marking schemes and step-by-step solutions.',
    },
    {
      title: '03. PDF, Image OCR & DOCX Extraction',
      body: 'Upload textbooks, worksheets, or photographed notes. Review extracted text with uncertain OCR sections flagged transparently before generating source-grounded or combined question sets.',
    },
    {
      title: '04. Custom Template Studio & Smart Layout Engine',
      body: 'Build reusable multi-slide templates with {{placeholder}} tokens. AI populates content into your template without altering your colors, fonts, shapes, or institute branding.',
    },
    {
      title: '05. Online Presentation Editor & Quality Checker',
      body: 'Drag, resize, edit typography, reorder slides, regenerate or translate single slides, and run an automated pre-export quality check for contrast, overflow, and Devanagari rendering.',
    },
    {
      title: '06. Editable PPTX & Selectable-Text PDF Exports',
      body: 'Every text box, table, and shape exports as a native PowerPoint element in 16:9, 4:3, or A4. Question papers export alongside separate clean Answer Key PDFs.',
    },
  ];

  return (
    <PublicLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <h1 className="font-display text-4xl font-bold tracking-tight">Platform Capabilities</h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400 max-w-2xl">
          Every workflow in VidyaDeck is built around structured, verifiable schemas — from curriculum-aligned assessments to editable presentation files.
        </p>

        <div className="mt-12 grid md:grid-cols-2 gap-6">
          {modules.map((m) => (
            <div
              key={m.title}
              className="p-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
            >
              <h2 className="font-display text-xl font-semibold">{m.title}</h2>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{m.body}</p>
            </div>
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}

export function PublicTemplatesPage() {
  const [domain, setDomain] = useState<'All' | 'Education' | 'Business'>('All');
  const [category, setCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [publicTemplates, setPublicTemplates] = useState<SlideTemplate[]>([]);

  useEffect(() => {
    void listPublicTemplates().then(setPublicTemplates).catch(() => {});
  }, []);

  const combinedTemplates = [...publicTemplates, ...BUILTIN_TEMPLATES];

  const filtered = combinedTemplates.filter((t) => {
    if (domain !== 'All' && t.domain !== domain) return false;
    if (category !== 'All' && t.category !== category) return false;
    if (
      search.trim() &&
      !`${t.name} ${t.category} ${t.description}`.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const categories =
    domain === 'All'
      ? [...TEMPLATE_CATEGORIES.Education, ...TEMPLATE_CATEGORIES.Business]
      : TEMPLATE_CATEGORIES[domain];

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">Templates</h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Ready-made templates chuno ya apni example slide photo daal kar naya template banao.
            </p>
          </div>
          <Link
            to="/template-studio"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:opacity-95 rounded-xl whitespace-nowrap self-start shadow-sm"
          >
            <ImagePlus className="w-4 h-4" />
            Upload Example Slide
          </Link>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 mb-8">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search templates by subject, exam, or presentation type..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
            {(['All', 'Education', 'Business'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDomain(d);
                  setCategory('All');
                }}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  domain === d
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
          >
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((tpl) => {
            const slide = buildSlidesFromSpecs(
              [{ layoutType: 'title', title: tpl.name, subtitle: tpl.description }],
              tpl,
              { subject: tpl.category, className: tpl.domain },
            )[0];
            return (
              <div
                key={tpl.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="p-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                  <SlideCanvasPreview slide={slide} aspectRatio="16:9" className="rounded" />
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tpl.domain} · {tpl.category} · {tpl.layouts.length} layouts
                    {tpl.isPremium ? ' · Premium' : ''}
                  </p>
                  <h2 className="mt-1 font-display text-lg font-semibold">{tpl.name}</h2>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 flex-1">{tpl.description}</p>
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <Link
                      to={`/presentation-generator?template=${tpl.id}`}
                      className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Use Template
                    </Link>
                    <Link
                      to={`/template-studio?duplicate=${tpl.id}`}
                      className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      Customize in Studio
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </PublicLayout>
  );
}

export function PricingPage() {
  const { platformConfig } = useAuth();
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-2xl">
          <h1 className="font-display text-4xl font-bold tracking-tight">Plans & Credit Pricing</h1>
          <p className="mt-3 text-slate-600 dark:text-slate-400">
            Predictable credits with transparent pre-generation cost previews. All plans include Hindi & English support and native editable PPTX exports.
          </p>
        </div>

        <div className="mt-8 inline-flex p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setCycle('monthly')}
            className={`px-4 py-2 text-xs font-medium rounded-md ${
              cycle === 'monthly' ? 'bg-white dark:bg-slate-800 shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Monthly Billing
          </button>
          <button
            type="button"
            onClick={() => setCycle('annual')}
            className={`px-4 py-2 text-xs font-medium rounded-md ${
              cycle === 'annual' ? 'bg-white dark:bg-slate-800 shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Annual Billing (Save 16%)
          </button>
        </div>

        <div className="mt-8 grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {platformConfig.plans.map((plan) => {
            const price =
              cycle === 'annual' ? Math.round(plan.annualPriceInr / 12) : plan.monthlyPriceInr;
            return (
              <div
                key={plan.id}
                className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col"
              >
                <p className="text-xs text-slate-500">{plan.audience}</p>
                <h2 className="mt-1 font-display text-xl font-bold">{plan.name}</h2>
                <p className="mt-4 font-mono text-3xl font-bold tabular-nums">
                  ₹{price.toLocaleString('en-IN')}
                  <span className="text-xs font-sans font-normal text-slate-500"> / mo</span>
                </p>
                <p className="mt-1 text-xs font-mono text-blue-600 dark:text-blue-400 tabular-nums">
                  {plan.monthlyCredits.toLocaleString('en-IN')} monthly credits · {plan.teamSeats} seat(s)
                </p>
                <ul className="mt-6 space-y-2.5 text-sm flex-1">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <span className="text-slate-600 dark:text-slate-300">{f}</span>
                    </li>
                  ))}
                </ul>
                <Link
                  to="/billing"
                  className="mt-6 py-2.5 text-center text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  Select {plan.name}
                </Link>
              </div>
            );
          })}
        </div>

        {/* Credit Rate Card */}
        <div className="mt-14 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 overflow-x-auto">
          <h2 className="font-display text-xl font-semibold mb-4">Standard Credit Consumption</h2>
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Operation</th>
                <th className="py-2.5 pr-4 font-medium text-right">Credits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr>
                <td className="py-2.5">10 Objective / MCQ Questions with Answers</td>
                <td className="py-2.5 text-right font-mono tabular-nums">{platformConfig.creditCosts.mcqPer10} credits</td>
              </tr>
              <tr>
                <td className="py-2.5">10 Subjective Questions with Marking Schemes</td>
                <td className="py-2.5 text-right font-mono tabular-nums">{platformConfig.creditCosts.subjectivePer10} credits</td>
              </tr>
              <tr>
                <td className="py-2.5">10 Presentation Slides (Smart Layout + Notes)</td>
                <td className="py-2.5 text-right font-mono tabular-nums">{platformConfig.creditCosts.slidesPer10} credits</td>
              </tr>
              <tr>
                <td className="py-2.5">Regenerate / Translate Single Slide</td>
                <td className="py-2.5 text-right font-mono tabular-nums">{platformConfig.creditCosts.regenerateSlide} credit</td>
              </tr>
              <tr>
                <td className="py-2.5">PDF / Image OCR Extraction (per page)</td>
                <td className="py-2.5 text-right font-mono tabular-nums">{platformConfig.creditCosts.documentOcrPerPage} credit</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </PublicLayout>
  );
}

export function AboutPage() {
  return (
    <PublicLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
        <h1 className="font-display text-4xl font-bold tracking-tight">About VidyaDeck</h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          VidyaDeck was engineered to solve a daily bottleneck faced by Indian educators, coaching institutes, students, and corporate trainers: turning syllabus chapters, reference PDFs, and ideas into accurate question papers and editable presentations without hours of repetitive formatting.
        </p>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          Instead of locking users into non-editable images or single-language templates, VidyaDeck combines bilingual Hindi/English AI generation, transparent OCR review, a canonical JSON slide engine, and native PowerPoint/PDF export parity.
        </p>
      </div>
    </PublicLayout>
  );
}

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !email.includes('@') || message.trim().length < 5) {
      setError('Please enter your name, a valid email address, and a message of at least 5 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await submitContactMessage({ name, email, organization, message });
      setSubmitted(true);
      setName('');
      setEmail('');
      setOrganization('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <h1 className="font-display text-4xl font-bold tracking-tight">Contact Us</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          Questions about Institute plans, custom faculty onboarding, or enterprise licensing? Send us a message.
        </p>

        {submitted ? (
          <div className="mt-8 p-6 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200">
            <h2 className="font-semibold">Message received</h2>
            <p className="mt-1 text-sm">Thank you for contacting VidyaDeck. Our team will respond within 1 business day.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-8 space-y-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
            {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            <div>
              <label className="block text-sm font-medium mb-1.5">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Work or School Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">School / Coaching Institute / Company (Optional)</label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Message</label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg"
            >
              {submitting ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        )}
      </div>
    </PublicLayout>
  );
}

export function FaqPage() {
  const items = [
    ['Which boards and exams are supported?', 'CBSE, ICSE/ISC, NCERT, UP Board, Bihar Board, MP Board, RBSE, Maharashtra Board, JEE, NEET, CUET, UPSC/SSC, and corporate training.'],
    ['Can I edit generated slides after downloading?', 'Yes. PPTX files contain individually editable text boxes, shapes, native tables, and speaker notes compatible with Microsoft PowerPoint, Google Slides, and LibreOffice Impress.'],
    ['How does OCR handle blurry photographs?', 'Our document engine explicitly flags low-confidence segments and never fabricates unreadable words. You can edit the extracted text before generating questions.'],
    ['Can I cancel my subscription anytime?', 'Yes. Paid subscriptions stop renewing at the end of the current billing period while preserving your saved projects and question bank.'],
  ];

  return (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <h1 className="font-display text-4xl font-bold tracking-tight mb-10">Frequently Asked Questions</h1>
        <div className="space-y-6">
          {items.map(([q, a]) => (
            <div key={q} className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
              <h2 className="font-display text-lg font-semibold">{q}</h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{a}</p>
            </div>
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}

export function LegalPage({ type }: { type: 'privacy' | 'terms' | 'refund' }) {
  const titles = {
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    refund: 'Refund & Cancellation Policy',
  };

  return (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-5">
        <h1 className="font-display text-4xl font-bold tracking-tight">{titles[type]}</h1>
        <p className="text-sm text-slate-500">Effective Date: January 2026</p>
        {type === 'privacy' && (
          <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>VidyaDeck isolates every user's presentations, question sets, question bank items, uploaded documents, and account details behind strict authenticated ownership policies. Other users cannot view or list your private files.</p>
            <p>Uploaded PDFs, DOCX files, and images are processed exclusively to extract text for your requested generation. You may delete your documents or your entire account at any time from Settings.</p>
            <p>AI API keys and payment credentials are kept strictly on the server and are never exposed in client browsers.</p>
          </div>
        )}
        {type === 'terms' && (
          <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>You retain full ownership of all presentations, custom templates, and question papers you create on VidyaDeck. AI-generated questions are advisory educational content and should be reviewed by faculty before high-stakes examinations.</p>
            <p>VidyaDeck clearly distinguishes AI-generated questions from uploaded source material and never fabricates official previous-year board tags.</p>
          </div>
        )}
        {type === 'refund' && (
          <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>Failed AI generation jobs automatically avoid or refund credit deductions. Subscription upgrades are eligible for a full refund within 7 days of initial purchase if fewer than 15% of monthly credits have been consumed.</p>
            <p>To request a billing review, open a support ticket from your workspace Help center or contact our team with your invoice reference.</p>
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
