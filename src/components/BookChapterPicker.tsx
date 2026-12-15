import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, X } from 'lucide-react';
import type { BookChapterDoc } from '../types/canonical.ts';

interface BookChapterPickerProps {
  chapters: BookChapterDoc[];
  selectedChapterId: string | null;
  onSelectChapter: (chapter: BookChapterDoc | null) => void;
}

export function BookChapterPicker({
  chapters,
  selectedChapterId,
  onSelectChapter,
}: BookChapterPickerProps) {
  const [selectedClass, setSelectedClass] = useState('All');
  const [selectedSubject, setSelectedSubject] = useState('All');

  const classes = useMemo(
    () => Array.from(new Set(chapters.map((c) => c.className))),
    [chapters],
  );

  const subjects = useMemo(() => {
    const scoped =
      selectedClass === 'All'
        ? chapters
        : chapters.filter((c) => c.className === selectedClass);
    return Array.from(new Set(scoped.map((c) => c.subject)));
  }, [chapters, selectedClass]);

  const filteredChapters = useMemo(
    () =>
      chapters.filter((c) => {
        if (selectedClass !== 'All' && c.className !== selectedClass) return false;
        if (selectedSubject !== 'All' && c.subject !== selectedSubject) return false;
        return true;
      }),
    [chapters, selectedClass, selectedSubject],
  );

  const activeChapter = chapters.find((c) => c.id === selectedChapterId) || null;

  if (chapters.length === 0) return null;

  return (
    <div className="p-3.5 rounded-xl bg-gradient-to-r from-emerald-50 via-teal-50 to-cyan-50 dark:from-emerald-950/30 dark:via-teal-950/20 dark:to-cyan-950/20 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
          Kitab se Chapter Chuno (Book Library)
        </p>
        {activeChapter && (
          <button
            type="button"
            onClick={() => onSelectChapter(null)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline"
          >
            <X className="w-3 h-3" /> Clear
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <select
          value={selectedClass}
          onChange={(e) => {
            setSelectedClass(e.target.value);
            setSelectedSubject('All');
          }}
          className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-emerald-200 dark:border-slate-700 rounded-lg"
        >
          <option value="All">All Classes ({chapters.length})</option>
          {classes.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={selectedSubject}
          onChange={(e) => setSelectedSubject(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-emerald-200 dark:border-slate-700 rounded-lg"
        >
          <option value="All">All Subjects</option>
          {subjects.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <select
        value={selectedChapterId || ''}
        onChange={(e) => {
          const found = chapters.find((c) => c.id === e.target.value) || null;
          onSelectChapter(found);
        }}
        className="w-full px-2.5 py-2 text-xs font-medium bg-white dark:bg-slate-950 border border-emerald-200 dark:border-slate-700 rounded-lg"
      >
        <option value="">-- Book ka Chapter Chunein (Optional) --</option>
        {filteredChapters.map((c) => (
          <option key={c.id} value={c.id}>
            {c.className} · {c.subject} — {c.chapterName} ({c.board})
          </option>
        ))}
      </select>

      {activeChapter && (
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            Book chapter load ho gaya: {activeChapter.chapterName} (AI isi kitab se banayega)
          </span>
        </div>
      )}
    </div>
  );
}
