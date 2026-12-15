import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Download,
  FileText,
  Presentation,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { BookChapterPicker } from '../components/BookChapterPicker.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import {
  CLASS_LEVELS,
  estimateQuestionCredits,
  INDIAN_BOARDS,
  OBJECTIVE_QUESTION_TYPES,
  SUBJECTIVE_QUESTION_TYPES,
} from '../data/platformConfig.ts';
import {
  addQuestionBankItem,
  createNotification,
  createPresentation,
  createQuestionSet,
  listBookChapters,
  logDownloadRecord,
  saveUploadedDoc,
} from '../lib/firestoreService.ts';
import { exportQuestionPaperToPdf } from '../lib/exportEngine.ts';
import { BUILTIN_TEMPLATES } from '../data/templates.ts';
import { buildSlidesFromSpecs } from '../lib/layoutEngine.ts';
import type { BookChapterDoc, GeneratedQuestion, QuestionSetDoc } from '../types/canonical.ts';

export function QuestionGeneratorPage() {
  const { user, profile, platformConfig, spendCredits } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'ai' | 'upload' | 'combined'>(
    (searchParams.get('mode') as 'ai' | 'upload' | 'combined') || 'ai',
  );
  const [activeTab, setActiveTab] = useState<'generate' | 'paper'>(
    searchParams.get('tab') === 'paper' ? 'paper' : 'generate',
  );

  // Generation settings
  const [className, setClassName] = useState('Class 10');
  const [board, setBoard] = useState('CBSE');
  const [subject, setSubject] = useState('Science');
  const [chapter, setChapter] = useState('Light — Reflection and Refraction');
  const [topic, setTopic] = useState('');
  const [category, setCategory] = useState<'objective' | 'subjective' | 'mixed'>('objective');
  const [selectedTypes, setSelectedTypes] = useState<string[]>(['MCQ']);
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard' | 'Mixed'>('Mixed');
  const [language, setLanguage] = useState('English');
  const [marksPerQuestion, setMarksPerQuestion] = useState(1);
  const [includeAnswers, setIncludeAnswers] = useState(true);
  const [includeExplanations, setIncludeExplanations] = useState(true);
  const [includeMarkingScheme, setIncludeMarkingScheme] = useState(true);

  // Document Upload & OCR State
  const [uploading, setUploading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [extractedText, setExtractedText] = useState('');
  const [uncertainSegments, setUncertainSegments] = useState<string[]>([]);
  const [ocrUsed, setOcrUsed] = useState(false);
  const [bookChapters, setBookChapters] = useState<BookChapterDoc[]>([]);
  const [selectedBookChapterId, setSelectedBookChapterId] = useState<string | null>(null);

  useEffect(() => {
    void listBookChapters().then(setBookChapters).catch(console.error);
  }, []);

  const handleSelectBookChapter = (chap: BookChapterDoc | null) => {
    if (!chap) {
      setSelectedBookChapterId(null);
      setExtractedText('');
      setUploadedFileName('');
      return;
    }
    setSelectedBookChapterId(chap.id);
    setClassName(chap.className);
    if (INDIAN_BOARDS.includes(chap.board)) setBoard(chap.board);
    setSubject(chap.subject);
    setChapter(chap.chapterName);
    if (chap.language) setLanguage(chap.language);
    setExtractedText(chap.content.slice(0, 15000));
    setUploadedFileName(`${chap.className} ${chap.subject} — ${chap.chapterName}`);
    setMode('upload');
    setStatusMessage(`Book chapter "${chap.chapterName}" load ho gaya! Ab Generate dabaiye.`);
  };

  // Question Paper Builder Meta
  const [institutionName, setInstitutionName] = useState('VidyaDeck Model Academy');
  const [examTitle, setExamTitle] = useState('Unit Assessment — Science');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [instructions, setInstructions] = useState(
    'All questions are compulsory.\nMarks are indicated against each question.\nRead Assertion-Reason options carefully.',
  );

  // Generated Results
  const [questions, setQuestions] = useState<GeneratedQuestion[]>([]);
  const [qualityMeta, setQualityMeta] = useState<{ duplicatesRemoved: number; flaggedCount: number } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');

  const availableTypes =
    category === 'objective'
      ? OBJECTIVE_QUESTION_TYPES
      : category === 'subjective'
        ? SUBJECTIVE_QUESTION_TYPES
        : [...OBJECTIVE_QUESTION_TYPES.slice(0, 5), ...SUBJECTIVE_QUESTION_TYPES.slice(0, 5)];

  const estimatedCost = estimateQuestionCredits(count, category, platformConfig.creditCosts);

  const toggleType = (t: string) => {
    setSelectedTypes((prev) =>
      prev.includes(t) ? (prev.length > 1 ? prev.filter((x) => x !== t) : prev) : [...prev, t],
    );
  };

  const handleFileUpload = async (file: File) => {
    if (!user) return;
    setError('');
    if (file.size > 15 * 1024 * 1024) {
      setError('File exceeds 15MB size limit.');
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await authFetch('/api/documents/extract', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Document extraction failed.');

      if (data.creditCost > 0) {
        await spendCredits(data.creditCost, 'document_ocr', `Extracted ${data.fileName}`);
      }
      setUploadedFileName(data.fileName);
      setExtractedText(data.extractedText || '');
      setUncertainSegments(data.uncertainSegments || []);
      setOcrUsed(Boolean(data.ocrUsed));

      await saveUploadedDoc(user.uid, {
        fileName: data.fileName,
        mimeType: data.mimeType,
        sizeBytes: data.sizeBytes,
        pageCount: data.pageCount,
        extractedText: data.extractedText || '',
        uncertainSegments: data.uncertainSegments || [],
        ocrUsed: Boolean(data.ocrUsed),
        status: data.status || 'processed',
      });
      setStatusMessage(`Extracted text from ${data.fileName}. Review text below before generating.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError('');
    setStatusMessage('');

    if ((mode === 'upload' || mode === 'combined') && extractedText.trim().length < 20) {
      setError('Please upload a PDF, DOCX, TXT, or image (or paste extracted text) before generating.');
      return;
    }
    if ((profile?.credits ?? 0) < estimatedCost) {
      setError(`Insufficient credits. Required: ${estimatedCost}, Available: ${profile?.credits ?? 0}.`);
      return;
    }

    setGenerating(true);
    try {
      const res = await authFetch('/api/ai/generate-questions', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey: `qgen-${Date.now()}`,
          mode,
          className,
          board,
          subject,
          chapter,
          topic,
          count,
          category,
          questionTypes: selectedTypes,
          difficulty,
          language,
          marksPerQuestion,
          includeAnswers,
          includeExplanations,
          includeMarkingScheme,
          uploadedText: mode === 'ai' ? undefined : extractedText,
          examPattern: board,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Question generation failed.');

      await spendCredits(data.creditCost || estimatedCost, 'generate_questions', `${subject} - ${chapter}`);
      setQuestions(data.questions || []);
      setQualityMeta(data.qualitySummary || null);
      setExamTitle(`${className} ${subject} — ${chapter}`);
      setStatusMessage(`Generated ${(data.questions || []).length} validated questions.`);
      await createNotification(
        user.uid,
        'Questions ready',
        `Generated ${(data.questions || []).length} ${language} questions for ${chapter}.`,
        'generation',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveSet = async () => {
    if (!user || questions.length === 0) return;
    setSaving(true);
    try {
      await createQuestionSet(user.uid, {
        title: examTitle || `${className} ${subject} — ${chapter}`,
        mode: activeTab === 'paper' ? 'paper' : mode,
        className,
        board,
        subject,
        chapter,
        language,
        difficulty,
        totalMarks: questions.reduce((s, q) => s + q.marks, 0),
        durationMinutes,
        institutionName,
        instructions: instructions.split('\n').filter((l) => l.trim()),
        questions,
      });
      setStatusMessage('Saved to My Question Sets.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveToBank = async (q: GeneratedQuestion) => {
    if (!user) return;
    try {
      await addQuestionBankItem(user.uid, {
        questionText: q.questionText,
        questionType: q.questionType,
        category: q.category,
        className,
        subject,
        chapter,
        topic,
        difficulty: q.difficulty,
        language,
        marks: q.marks,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        provenance: q.provenance,
        tags: q.tags || [subject, chapter],
      });
      setStatusMessage('Question saved to your Question Bank.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add to Question Bank.');
    }
  };

  const handleExportPaper = async (answersOnly: boolean) => {
    if (!user || questions.length === 0) return;
    const paperDoc: QuestionSetDoc = {
      id: `paper-${Date.now()}`,
      ownerId: user.uid,
      title: examTitle || `${className} ${subject} — ${chapter}`,
      mode: 'paper',
      className,
      board,
      subject,
      chapter,
      language,
      totalMarks: questions.reduce((s, q) => s + q.marks, 0),
      durationMinutes,
      institutionName,
      instructions: instructions.split('\n').filter((l) => l.trim()),
      questions,
    };
    exportQuestionPaperToPdf(paperDoc, answersOnly);
    await logDownloadRecord(user.uid, {
      title: answersOnly ? `${paperDoc.title} (Answer Key)` : paperDoc.title,
      format: answersOnly ? 'ANSWER_KEY_PDF' : 'PAPER_PDF',
      sourceType: 'question_set',
      sourceId: paperDoc.id,
      aspectRatio: 'A4',
    });
  };

  const handleConvertToMcqDeck = async () => {
    if (!user || questions.length === 0) return;
    const tpl = BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-mcq-quiz-master') || BUILTIN_TEMPLATES[0];
    const specs = [
      {
        layoutType: 'title' as const,
        title: examTitle || `${className} ${subject}`,
        subtitle: `${chapter} · ${questions.length} Practice Questions`,
      },
      ...questions.slice(0, 20).map((q, i) => ({
        layoutType: q.options && q.options.length >= 2 ? ('mcq' as const) : ('content' as const),
        title: `Question ${i + 1} (${q.marks}M · ${q.difficulty})`,
        question: q.questionText,
        body: `${q.questionText}\n\nModel Answer: ${q.correctAnswer}\n${q.explanation || ''}`,
        options: q.options,
        answer: q.correctAnswer,
        explanation: q.explanation,
      })),
    ];
    const slides = buildSlidesFromSpecs(specs, tpl, { subject, className, chapter });
    const presId = await createPresentation(user.uid, {
      title: `${examTitle} (Slide Deck)`,
      subject,
      className,
      language,
      templateId: tpl.id,
      aspectRatio: '16:9',
      slideCount: slides.length,
      slides,
      status: 'draft',
    });
    navigate(`/editor/${presId}`);
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    const next = [...questions];
    [next[idx], next[target]] = [next[target], next[idx]];
    setQuestions(next);
  };

  return (
    <AppShell
      title="Question Generator"
      actions={
        <div className="inline-flex p-1 bg-emerald-50 dark:bg-slate-800 border border-emerald-100 dark:border-slate-700 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('generate')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
              activeTab === 'generate'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Generator
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('paper')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
              activeTab === 'paper'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Paper ({questions.length})
          </button>
        </div>
      }
    >
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Controls */}
        <div className="lg:col-span-5 space-y-5">
          <BookChapterPicker
            chapters={bookChapters}
            selectedChapterId={selectedBookChapterId}
            onSelectChapter={handleSelectBookChapter}
          />

          {/* Generation Mode Switcher */}
          <div className="p-1 bg-emerald-50/70 dark:bg-slate-900 border border-emerald-200/70 dark:border-slate-800 rounded-xl grid grid-cols-3 gap-1">
            {[
              { id: 'ai', label: 'AI Only' },
              { id: 'upload', label: 'Upload OCR' },
              { id: 'combined', label: 'Combined' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id as 'ai' | 'upload' | 'combined')}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                  mode === m.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-emerald-700'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Document Upload Panel for Mode 2 & Mode 3 */}
          {(mode === 'upload' || mode === 'combined') && (
            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold">Document Upload & OCR</h3>
                <span className="text-xs text-slate-500">PDF · DOCX · TXT · JPG/PNG</span>
              </div>
              <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 rounded-lg p-5 text-center cursor-pointer transition-colors">
                <Upload className="w-5 h-5 mx-auto text-blue-600 mb-2" />
                <p className="text-sm font-medium">
                  {uploading ? 'Extracting & running OCR...' : uploadedFileName || 'Click to upload chapter PDF, DOCX, or photo'}
                </p>
                <p className="text-xs text-slate-500 mt-1">Max 15MB · Scanned Hindi & English supported</p>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileUpload(f);
                  }}
                />
              </label>

              {uncertainSegments.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    OCR uncertain segments — please verify before generating:
                  </div>
                  <ul className="list-disc pl-4">
                    {uncertainSegments.map((seg, i) => (
                      <li key={i}>{seg}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Extracted Text Preview {ocrUsed ? '(OCR Verified — Editable)' : '(Editable)'}
                </label>
                <textarea
                  rows={5}
                  value={extractedText}
                  onChange={(e) => setExtractedText(e.target.value)}
                  placeholder="Uploaded text will appear here. You can also paste chapter notes directly."
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
            </div>
          )}

          {/* Main Settings Form */}
          <form
            onSubmit={handleGenerate}
            className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Class / Level</label>
                <select
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {CLASS_LEVELS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Board / Exam</label>
                <select
                  value={board}
                  onChange={(e) => setBoard(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {INDIAN_BOARDS.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="English">English</option>
                  <option value="Hindi">Hindi (हिन्दी)</option>
                  <option value="Hinglish">Hinglish</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Chapter / Unit</label>
              <input
                type="text"
                required
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Specific Topic (Optional)</label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Spherical mirrors, Lens formula"
                className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => {
                    const next = e.target.value as 'objective' | 'subjective' | 'mixed';
                    setCategory(next);
                    setSelectedTypes(next === 'subjective' ? ['Short answer'] : ['MCQ']);
                  }}
                  className="w-full px-2.5 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="objective">Objective</option>
                  <option value="subjective">Subjective</option>
                  <option value="mixed">Mixed</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard' | 'Mixed')}
                  className="w-full px-2.5 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                  <option value="Mixed">Mixed</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Quantity</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={count}
                  onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value))))}
                  className="w-full px-2.5 py-2 text-sm font-mono bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5">Question Formats (select one or more)</label>
              <div className="flex flex-wrap gap-1.5">
                {availableTypes.map((t) => {
                  const active = selectedTypes.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleType(t)}
                      className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                        active
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-transparent border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-medium mb-1">Marks / Q</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={marksPerQuestion}
                  onChange={(e) => setMarksPerQuestion(Math.max(1, Number(e.target.value)))}
                  className="w-full px-3 py-1.5 text-sm font-mono bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex flex-col justify-center gap-1.5 text-xs pt-3">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={includeAnswers} onChange={(e) => setIncludeAnswers(e.target.checked)} />
                  Answer Key
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={includeExplanations} onChange={(e) => setIncludeExplanations(e.target.checked)} />
                  Explanations
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={includeMarkingScheme} onChange={(e) => setIncludeMarkingScheme(e.target.checked)} />
                  Marking Scheme
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500">Cost</span>
              <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {estimatedCost} cr (Bal: {profile?.credits ?? 0})
              </span>
            </div>

            <button
              type="submit"
              disabled={generating}
              className="w-full py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-600 hover:opacity-95 disabled:opacity-60 rounded-xl transition-opacity shadow-sm"
            >
              {generating ? 'Generating...' : `Generate ${count} Questions`}
            </button>
          </form>
        </div>

        {/* Right Output / Paper Builder */}
        <div className="lg:col-span-7 space-y-5">
          {error && (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {statusMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-700 dark:text-emerald-300">
              {statusMessage}
            </div>
          )}

          {activeTab === 'paper' && (
            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
              <h3 className="font-display text-base font-semibold">Question Paper Header Settings</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Institution Name</label>
                  <input
                    type="text"
                    value={institutionName}
                    onChange={(e) => setInstitutionName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Exam Title</label>
                  <input
                    type="text"
                    value={examTitle}
                    onChange={(e) => setExamTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Duration (minutes)</label>
                  <input
                    type="number"
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Total Marks (Auto-calculated)</label>
                  <div className="px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg tabular-nums">
                    {questions.reduce((s, q) => s + q.marks, 0)} marks
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">General Instructions (one per line)</label>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
          )}

          {/* Action Toolbar */}
          {questions.length > 0 && (
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-400">
                <span className="font-mono font-semibold text-slate-900 dark:text-white">{questions.length}</span> questions ·{' '}
                <span className="font-mono">{questions.reduce((s, q) => s + q.marks, 0)}</span> total marks
                {qualityMeta && ` · ${qualityMeta.duplicatesRemoved} duplicates filtered`}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveSet()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Set
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportPaper(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Question Paper PDF
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportPaper(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Answer Key PDF
                </button>
                <button
                  type="button"
                  onClick={() => void handleConvertToMcqDeck()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
                >
                  <Presentation className="w-3.5 h-3.5" />
                  Make Slides
                </button>
              </div>
            </div>
          )}

          {/* Question Cards */}
          {questions.length === 0 ? (
            <div className="p-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center">
              <p className="font-display text-lg font-semibold">No questions generated yet</p>
              <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">
                Configure your class, board, chapter, and question format on the left, then click Generate. Every question includes transparent provenance and quality checks.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Q{idx + 1} · {q.questionType} · {q.difficulty} · {q.sourceLabel || q.provenance}
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={q.marks}
                        onChange={(e) => {
                          const val = Math.max(1, Number(e.target.value));
                          setQuestions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, marks: val } : item)),
                          );
                        }}
                        className="w-12 px-1.5 py-0.5 text-xs font-mono text-center border border-slate-200 dark:border-slate-700 rounded"
                        title="Marks"
                      />
                      <span className="text-xs text-slate-400 mr-1">M</span>
                      <button type="button" onClick={() => moveQuestion(idx, -1)} className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white" title="Move up">
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => moveQuestion(idx, 1)} className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white" title="Move down">
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => void handleSaveToBank(q)} className="p-1 text-slate-400 hover:text-blue-600" title="Save to Question Bank">
                        <BookmarkPlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-slate-400 hover:text-red-600"
                        title="Remove question"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-sm font-medium text-slate-900 dark:text-white leading-relaxed">
                    {q.questionText}
                  </p>

                  {q.options && q.options.length > 0 && (
                    <div className="grid sm:grid-cols-2 gap-2 pt-1">
                      {q.options.map((opt, oIdx) => (
                        <div
                          key={oIdx}
                          className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                        >
                          <span className="font-mono font-semibold mr-1.5">{String.fromCharCode(65 + oIdx)}.</span>
                          {opt}
                        </div>
                      ))}
                    </div>
                  )}

                  {includeAnswers && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs space-y-1.5">
                      <p className="text-emerald-700 dark:text-emerald-400 font-medium">
                        Answer: {q.correctAnswer}
                      </p>
                      {q.explanation && (
                        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                          Explanation: {q.explanation}
                        </p>
                      )}
                      {q.markingScheme && (
                        <p className="text-slate-500 italic">Marking Scheme: {q.markingScheme}</p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
