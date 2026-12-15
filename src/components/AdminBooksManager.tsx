import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  FileUp,
  Loader2,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { CLASS_LEVELS, INDIAN_BOARDS } from '../data/platformConfig.ts';
import {
  adminCreateBookChapter,
  adminDeleteBookChapter,
  listBookChapters,
} from '../lib/firestoreService.ts';
import type { BookChapterDoc } from '../types/canonical.ts';

export function AdminBooksManager({ onNotify }: { onNotify: (msg: string) => void }) {
  const { user } = useAuth();
  const [chapters, setChapters] = useState<BookChapterDoc[]>([]);
  const [loading, setLoading] = useState(true);

  // Upload Form
  const [board, setBoard] = useState('Bihar Board');
  const [className, setClassName] = useState('Class 10');
  const [subject, setSubject] = useState('Science');
  const [bookTitle, setBookTitle] = useState('NCERT / State Textbook');
  const [chapterName, setChapterName] = useState('');
  const [language, setLanguage] = useState('Hindi');
  const [content, setContent] = useState('');
  const [fileName, setFileName] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterClass, setFilterClass] = useState('All');

  const loadChapters = async () => {
    setLoading(true);
    try {
      const list = await listBookChapters();
      setChapters(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadChapters();
  }, []);

  const handleBookFileUpload = async (file: File) => {
    setError('');
    if (file.size > 15 * 1024 * 1024) {
      setError('File 15MB se badi hai. Chapter-wise PDF ya TXT upload karein.');
      return;
    }
    setExtracting(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await authFetch('/api/documents/extract', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'File extract nahi ho payi.');

      const extracted = String(data.extractedText || '');
      setFileName(file.name);
      setContent(extracted.slice(0, 115000));
      if (!chapterName.trim()) {
        setChapterName(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
      }
      onNotify(`"${file.name}" se ${extracted.length.toLocaleString()} characters extract ho gaye! Ab Save dabaiye.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Book file read nahi ho payi.');
    } finally {
      setExtracting(false);
    }
  };

  const handleSaveChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError('');
    if (!chapterName.trim() || content.trim().length < 20) {
      setError('Chapter ka naam aur book ka text (kam se kam 20 letters) zaroori hai.');
      return;
    }
    setSaving(true);
    try {
      await adminCreateBookChapter(user.uid, user.email || '', {
        board,
        className,
        subject,
        bookTitle,
        chapterName,
        language,
        content,
        fileName,
      });
      setChapterName('');
      setContent('');
      setFileName('');
      onNotify(`Chapter "${chapterName}" Book Library me add ho gaya! Ab sabhi users isse AI slides & questions bana sakte hain.`);
      await loadChapters();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chapter save nahi ho paya.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (chap: BookChapterDoc) => {
    if (!user) return;
    await adminDeleteBookChapter(user.uid, user.email || '', chap.id, `${chap.className} ${chap.subject} - ${chap.chapterName}`);
    setChapters((prev) => prev.filter((c) => c.id !== chap.id));
    onNotify(`Chapter "${chap.chapterName}" delete ho gaya.`);
  };

  const filtered = chapters.filter((c) => {
    if (filterClass !== 'All' && c.className !== filterClass) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return `${c.board} ${c.className} ${c.subject} ${c.chapterName} ${c.bookTitle || ''}`
        .toLowerCase()
        .includes(q);
    }
    return true;
  });

  const uniqueClasses = Array.from(new Set(chapters.map((c) => c.className)));

  return (
    <div className="space-y-6">
      {/* Add Book Chapter Card */}
      <form
        onSubmit={handleSaveChapter}
        className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-emerald-50 via-teal-50 to-cyan-50 dark:from-emerald-950/30 dark:via-teal-950/20 dark:to-cyan-950/20 border-2 border-emerald-200 dark:border-emerald-800 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Sabhi Class ki Books / Chapters Upload Karo (Admin Only)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                PDF, DOCX, TXT ya book page photo upload karo — AI teachers ko usi book chapter se exact slides aur questions bana dega.
              </p>
            </div>
          </div>

          <label className="cursor-pointer inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 rounded-xl shadow-md shrink-0">
            {extracting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                PDF/Book Read Ho Rahi Hai...
              </>
            ) : (
              <>
                <FileUp className="w-4 h-4" />
                Upload Chapter PDF / Photo
              </>
            )}
            <input
              type="file"
              accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp"
              disabled={extracting}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleBookFileUpload(f);
              }}
            />
          </label>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-emerald-100 dark:border-slate-800 space-y-3.5">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Board</label>
              <select
                value={board}
                onChange={(e) => setBoard(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                {INDIAN_BOARDS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Class</label>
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
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Subject</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Maths, Science, Hindi"
                className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                <option value="Hindi">Hindi (हिन्दी)</option>
                <option value="English">English</option>
                <option value="Hinglish">Hinglish</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Chapter Name (Adhyay ka Naam)
              </label>
              <input
                type="text"
                required
                value={chapterName}
                onChange={(e) => setChapterName(e.target.value)}
                placeholder="e.g. Chapter 8: त्रिकोणमिति का परिचय (Trigonometry)"
                className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Book Name (Optional)
              </label>
              <input
                type="text"
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                placeholder="e.g. NCERT Ganit Bhag 1 / BTBC"
                className="w-full px-3 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Book Chapter Content {fileName ? `(${fileName})` : '(PDF upload ya direct paste karo)'}
              </label>
              <span className="text-[11px] font-mono text-slate-400">
                {content.length.toLocaleString()} / 115,000 chars
              </span>
            </div>
            <textarea
              rows={6}
              required
              value={content}
              onChange={(e) => setContent(e.target.value.slice(0, 115000))}
              placeholder="Upar PDF/Book upload karte hi chapter ka text yahan aa jayega, ya aap seedha copy-paste bhi kar sakte hain..."
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
            />
          </div>

          <button
            type="submit"
            disabled={saving || extracting}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 disabled:opacity-60 rounded-xl shadow-sm"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {saving ? 'Saving Chapter...' : 'Save Chapter to Book Library'}
          </button>
        </div>
      </form>

      {/* Saved Book Chapters List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold">
            Uploaded Book Chapters ({filtered.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chapter, subject..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
              />
            </div>
            <select
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              <option value="All">All Classes</option>
              {uniqueClasses.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="text-xs text-slate-500">Loading book chapters...</div>
        ) : filtered.length === 0 ? (
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            Abhi koi chapter upload nahi hai. Upar kisi bhi class ki book ka PDF ya text upload karein.
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">Class & Board</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Chapter</th>
                  <th className="px-4 py-3">Language</th>
                  <th className="px-4 py-3 text-right">Size</th>
                  <th className="px-4 py-3 text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((chap) => (
                  <tr key={chap.id}>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-bold text-slate-900 dark:text-white">{chap.className}</p>
                      <p className="text-slate-500">{chap.board}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {chap.subject}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-sm">{chap.chapterName}</p>
                      {chap.bookTitle && <p className="text-[11px] text-slate-500">{chap.bookTitle}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs">{chap.language}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-500">
                      {Math.max(1, Math.round(chap.content.length / 1000))}k chars
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDelete(chap)}
                        className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                        title="Delete chapter"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
