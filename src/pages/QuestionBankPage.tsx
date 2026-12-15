import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Plus, Search, Shuffle, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  addQuestionBankItem,
  deleteQuestionBankItem,
  deleteQuestionSet,
  listQuestionBank,
  listQuestionSets,
  logDownloadRecord,
} from '../lib/firestoreService.ts';
import { exportQuestionPaperToPdf } from '../lib/exportEngine.ts';
import type { QuestionBankItemDoc, QuestionSetDoc } from '../types/canonical.ts';

export function QuestionBankPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<QuestionBankItemDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [showAdd, setShowAdd] = useState(false);

  // Manual new question form
  const [questionText, setQuestionText] = useState('');
  const [subject, setSubject] = useState('Science');
  const [chapter, setChapter] = useState('');
  const [className, setClassName] = useState('Class 10');
  const [category, setCategory] = useState<'objective' | 'subjective'>('objective');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [language, setLanguage] = useState('English');
  const [marks, setMarks] = useState(1);
  const [correctAnswer, setCorrectAnswer] = useState('');
  const [tagsInput, setTagsInput] = useState('');

  useEffect(() => {
    if (!user) return;
    void listQuestionBank(user.uid)
      .then(setItems)
      .finally(() => setLoading(false));
  }, [user]);

  const filtered = items.filter((it) => {
    if (difficultyFilter !== 'All' && it.difficulty !== difficultyFilter) return false;
    if (categoryFilter !== 'All' && it.category !== categoryFilter) return false;
    if (
      search.trim() &&
      !`${it.questionText} ${it.subject} ${it.chapter || ''} ${(it.tags || []).join(' ')}`
        .toLowerCase()
        .includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !questionText.trim()) return;
    const id = await addQuestionBankItem(user.uid, {
      questionText: questionText.trim(),
      questionType: category === 'objective' ? 'MCQ' : 'Short answer',
      category,
      className,
      subject,
      chapter,
      difficulty,
      language,
      marks,
      correctAnswer: correctAnswer.trim(),
      provenance: 'user_provided',
      tags: tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    setItems((prev) => [
      {
        id,
        ownerId: user.uid,
        questionText: questionText.trim(),
        questionType: category === 'objective' ? 'MCQ' : 'Short answer',
        category,
        className,
        subject,
        chapter,
        difficulty,
        language,
        marks,
        correctAnswer: correctAnswer.trim(),
        provenance: 'user_provided',
        tags: tagsInput.split(',').map((t) => t.trim()).filter(Boolean),
      },
      ...prev,
    ]);
    setQuestionText('');
    setCorrectAnswer('');
    setShowAdd(false);
  };

  const handleRandomPaperExport = async () => {
    if (!user || filtered.length === 0) return;
    const shuffled = [...filtered].sort(() => Math.random() - 0.5).slice(0, 15);
    const paper: QuestionSetDoc = {
      id: `bank-paper-${Date.now()}`,
      ownerId: user.uid,
      title: `Question Bank Practice Paper (${shuffled.length} Questions)`,
      mode: 'paper',
      className: shuffled[0].className || 'Mixed',
      subject: shuffled[0].subject,
      language: shuffled[0].language,
      totalMarks: shuffled.reduce((s, q) => s + q.marks, 0),
      durationMinutes: 60,
      institutionName: 'VidyaDeck Question Bank',
      instructions: ['Generated from your saved Question Bank items.'],
      questions: shuffled.map((item) => ({
        id: item.id,
        questionText: item.questionText,
        questionType: item.questionType,
        category: item.category,
        difficulty: item.difficulty,
        marks: item.marks,
        options: item.options,
        correctAnswer: item.correctAnswer || '',
        explanation: item.explanation,
        provenance: item.provenance,
      })),
    };
    exportQuestionPaperToPdf(paper, false);
    await logDownloadRecord(user.uid, {
      title: paper.title,
      format: 'PAPER_PDF',
      sourceType: 'question_set',
      sourceId: paper.id,
      aspectRatio: 'A4',
    });
  };

  return (
    <AppShell
      title="Question Bank"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => void handleRandomPaperExport()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Random Paper PDF
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Question
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {showAdd && (
          <form
            onSubmit={handleAddManual}
            className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4"
          >
            <h3 className="font-display text-base font-semibold">Add Custom Question to Bank</h3>
            <textarea
              required
              rows={3}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Write your question in English or Hindi..."
              className="w-full px-3.5 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <div className="grid sm:grid-cols-4 gap-3">
              <input value={className} onChange={(e) => setClassName(e.target.value)} placeholder="Class" className="px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
              <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
              <input value={chapter} onChange={(e) => setChapter(e.target.value)} placeholder="Chapter" className="px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
              <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard')} className="px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg">
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <select value={category} onChange={(e) => setCategory(e.target.value as 'objective' | 'subjective')} className="px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg">
                <option value="objective">Objective</option>
                <option value="subjective">Subjective</option>
              </select>
              <input value={correctAnswer} onChange={(e) => setCorrectAnswer(e.target.value)} placeholder="Correct answer" className="px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
              <input value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="Tags (comma-separated)" className="px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
            </div>
            <div className="flex items-center gap-3">
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg">
                Save to Question Bank
              </button>
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs text-slate-600">
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Filter Bar */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search saved questions by text, subject, chapter, or tag..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
          </div>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
            <option value="All">All Categories</option>
            <option value="objective">Objective</option>
            <option value="subjective">Subjective</option>
          </select>
          <select value={difficultyFilter} onChange={(e) => setDifficultyFilter(e.target.value)} className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
            <option value="All">All Difficulties</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
        </div>

        {loading ? (
          <div className="h-32 bg-slate-100 dark:bg-slate-900 rounded-xl animate-pulse" />
        ) : filtered.length === 0 ? (
          <div className="p-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center">
            <p className="font-display text-base font-semibold">Your Question Bank is empty</p>
            <p className="mt-1 text-sm text-slate-500">
              Save generated questions from the Question Generator or add your own custom questions above.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs text-slate-500">
                    {item.className || 'General'} · {item.subject} {item.chapter ? `· ${item.chapter}` : ''} · {item.difficulty} · {item.marks}M · {item.provenance}
                  </p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{item.questionText}</p>
                  {item.correctAnswer && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">Answer: {item.correctAnswer}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteQuestionBankItem(item.id);
                    setItems((prev) => prev.filter((x) => x.id !== item.id));
                  }}
                  className="p-2 text-slate-400 hover:text-red-600 shrink-0"
                  title="Delete from bank"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export function MyQuestionsPage() {
  const { user } = useAuth();
  const [sets, setSets] = useState<QuestionSetDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!user) return;
    void listQuestionSets(user.uid)
      .then(setSets)
      .finally(() => setLoading(false));
  }, [user]);

  const filtered = sets.filter((s) =>
    `${s.title} ${s.subject} ${s.chapter || ''}`.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <AppShell
      title="My Question Sets & Papers"
      actions={
        <Link
          to="/question-generator"
          className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
        >
          New Question Set
        </Link>
      }
    >
      <div className="space-y-6">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your question sets..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
          />
        </div>

        {loading ? (
          <div className="h-32 bg-slate-100 dark:bg-slate-900 rounded-xl animate-pulse" />
        ) : filtered.length === 0 ? (
          <div className="p-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center">
            <p className="font-display text-base font-semibold">No saved question sets</p>
            <Link
              to="/question-generator"
              className="mt-4 inline-block px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg"
            >
              Generate Questions
            </Link>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-5">
            {filtered.map((qs) => (
              <div
                key={qs.id}
                className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-slate-500">
                    {qs.className || ''} · {qs.subject} · {qs.language} · {qs.questions?.length || 0} Qs · {qs.totalMarks || 0}M
                  </p>
                  <h3 className="mt-1 font-display text-lg font-semibold">{qs.title}</h3>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => exportQuestionPaperToPdf(qs, false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Paper PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => exportQuestionPaperToPdf(qs, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Answer Key
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteQuestionSet(qs.id);
                      setSets((prev) => prev.filter((x) => x.id !== qs.id));
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
