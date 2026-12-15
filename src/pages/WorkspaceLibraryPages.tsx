import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FilePlus2,
  FolderOpen,
  LayoutGrid,
  LayoutTemplate,
  List as ListIcon,
  MoreVertical,
  Play,
  Plus,
  Presentation,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { QuickEditableSlideCanvas } from '../components/QuickEditableSlideCanvas.tsx';
import { SlideCanvasPreview } from '../components/SlideCanvasPreview.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useTheme } from '../contexts/ThemeContext.tsx';
import { authFetch, deleteUser } from '../lib/firebase.ts';
import {
  createPresentation,
  createSupportTicket,
  deletePresentation,
  deleteUserTemplate,
  listCreditTransactions,
  listDownloads,
  listPresentations,
  listUserSupportTickets,
  listUserTemplates,
  savePresentation,
  togglePresentationFavorite,
  updateUserProfile,
} from '../lib/firestoreService.ts';
import { exportPresentationToPdf, exportPresentationToPptx } from '../lib/exportEngine.ts';
import { buildSlidesFromSpecs } from '../lib/layoutEngine.ts';
import type { PresentationDoc, SlideTemplate } from '../types/canonical.ts';

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') return Date.parse(ts) || 0;
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

export function MyPresentationsPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<PresentationDoc[]>([]);
  const [search, setSearch] = useState('');
  const [onlyFav, setOnlyFav] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'updated' | 'title' | 'slides'>('updated');
  const [sortDesc, setSortDesc] = useState(true);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [fabOpen, setFabOpen] = useState(false);
  const [creatingBlank, setCreatingBlank] = useState(false);
  const [renameTarget, setRenameTarget] = useState<PresentationDoc | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [loading, setLoading] = useState(true);

  // Lifted quick-edit card state
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [slideIdxMap, setSlideIdxMap] = useState<Record<string, number>>({});
  const [cardSaveState, setCardSaveState] = useState<'idle' | 'dirty' | 'saving' | 'saved'>('idle');
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveRef = useRef<{ id: string; slides: PresentationDoc['slides'] } | null>(null);

  useEffect(() => {
    if (!user) return;
    void listPresentations(user.uid)
      .then(setItems)
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    const closeMenus = () => {
      setOpenMenuId(null);
    };
    window.addEventListener('click', closeMenus);
    return () => window.removeEventListener('click', closeMenus);
  }, []);

  const flushPendingSave = useCallback(async () => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (!pending) return;
    pendingSaveRef.current = null;
    setCardSaveState('saving');
    try {
      await savePresentation(pending.id, { slides: pending.slides });
      setCardSaveState('saved');
    } catch (err) {
      console.error('Quick inline save failed:', err);
      pendingSaveRef.current = pending;
      setCardSaveState('dirty');
    }
  }, []);

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  const handleQuickTextEdit = useCallback(
    (presId: string, slideIndex: number, elementId: string, nextText: string) => {
      setItems((prev) =>
        prev.map((doc) => {
          if (doc.id !== presId) return doc;
          const nextSlides = (doc.slides || []).map((s, idx) =>
            idx === slideIndex
              ? {
                  ...s,
                  elements: s.elements.map((el) =>
                    el.id === elementId ? { ...el, text: nextText } : el,
                  ),
                }
              : s,
          );
          pendingSaveRef.current = { id: presId, slides: nextSlides };
          return { ...doc, slides: nextSlides };
        }),
      );
      setCardSaveState('dirty');
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = setTimeout(() => {
        void flushPendingSave();
      }, 1200);
    },
    [flushPendingSave],
  );

  const handleOpenFullEditor = async (presId: string, slideIndex: number) => {
    await flushPendingSave();
    navigate(`/editor/${presId}?slide=${slideIndex}`);
  };

  const handleLiftCard = async (presId: string) => {
    if (activeCardId === presId) return;
    if (activeCardId && pendingSaveRef.current) {
      await flushPendingSave();
    }
    setActiveCardId(presId);
    setCardSaveState('idle');
  };

  const handleLowerCard = async () => {
    if (pendingSaveRef.current) {
      await flushPendingSave();
    }
    setActiveCardId(null);
    setCardSaveState('idle');
  };

  const filtered = useMemo(() => {
    const base = items.filter((p) => {
      if (onlyFav && !p.favorite) return false;
      if (
        search.trim() &&
        !`${p.title} ${p.subject || ''} ${p.className || ''}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });

    return [...base].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'title') {
        cmp = a.title.localeCompare(b.title);
      } else if (sortBy === 'slides') {
        cmp = (a.slideCount || a.slides?.length || 0) - (b.slideCount || b.slides?.length || 0);
      } else {
        cmp = toMillis(a.updatedAt || a.createdAt) - toMillis(b.updatedAt || b.createdAt);
      }
      return sortDesc ? -cmp : cmp;
    });
  }, [items, onlyFav, search, sortBy, sortDesc]);

  const handleDuplicate = async (p: PresentationDoc) => {
    if (!user) return;
    const newId = await createPresentation(user.uid, {
      title: `${p.title} (Copy)`,
      subject: p.subject,
      className: p.className,
      language: p.language,
      templateId: p.templateId,
      aspectRatio: p.aspectRatio,
      slideCount: p.slides.length,
      slides: p.slides,
      status: 'draft',
    });
    navigate(`/editor/${newId}`);
  };

  const handleCreateBlank = async () => {
    if (!user || creatingBlank) return;
    setCreatingBlank(true);
    try {
      const newId = await createPresentation(user.uid, {
        title: 'Untitled presentation',
        subject: 'General',
        className: '',
        language: profile?.preferredLanguage || 'English',
        templateId: 'blank',
        aspectRatio: '16:9',
        slideCount: 1,
        slides: [
          {
            id: `slide-${Date.now()}`,
            layoutType: 'title',
            title: 'Untitled presentation',
            backgroundColor: '#FFFFFF',
            elements: [
              {
                id: `el-title-${Date.now()}`,
                type: 'text',
                x: 120,
                y: 230,
                width: 1040,
                height: 110,
                text: 'Click to add title',
                fontSize: 48,
                fontFamily: 'Bricolage Grotesque',
                fontWeight: '700',
                color: '#0F172A',
                textAlign: 'center',
                verticalAlign: 'middle',
                zIndex: 1,
              },
              {
                id: `el-sub-${Date.now()}`,
                type: 'text',
                x: 200,
                y: 360,
                width: 880,
                height: 70,
                text: 'Click to add subtitle',
                fontSize: 24,
                fontFamily: 'Plus Jakarta Sans',
                fontWeight: '400',
                color: '#64748B',
                textAlign: 'center',
                verticalAlign: 'middle',
                zIndex: 2,
              },
            ],
          },
        ],
        status: 'draft',
      });
      navigate(`/editor/${newId}`);
    } finally {
      setCreatingBlank(false);
      setFabOpen(false);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;
    const nextTitle = renameValue.trim();
    await savePresentation(renameTarget.id, { title: nextTitle });
    setItems((prev) => prev.map((x) => (x.id === renameTarget.id ? { ...x, title: nextTitle } : x)));
    setRenameTarget(null);
    setRenameValue('');
  };

  const renderCardMenu = (p: PresentationDoc) => (
    <div
      onClick={(e) => e.stopPropagation()}
      className="absolute right-2 top-11 z-30 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1.5 text-xs"
    >
      <Link
        to={`/editor/${p.id}`}
        className="w-full px-3.5 py-2 flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <Edit3 className="w-3.5 h-3.5" /> Open in Editor
      </Link>
      <Link
        to={`/editor/${p.id}?present=1`}
        className="w-full px-3.5 py-2 flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <Play className="w-3.5 h-3.5" /> Present Slideshow
      </Link>
      <button
        type="button"
        onClick={() => {
          setRenameTarget(p);
          setRenameValue(p.title);
          setOpenMenuId(null);
        }}
        className="w-full px-3.5 py-2 flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
      >
        <Edit3 className="w-3.5 h-3.5" /> Rename
      </button>
      <button
        type="button"
        onClick={async () => {
          setOpenMenuId(null);
          await togglePresentationFavorite(p.id, !p.favorite);
          setItems((prev) =>
            prev.map((x) => (x.id === p.id ? { ...x, favorite: !p.favorite } : x)),
          );
        }}
        className="w-full px-3.5 py-2 flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
      >
        <Star className={`w-3.5 h-3.5 ${p.favorite ? 'fill-amber-400 text-amber-500' : ''}`} />
        {p.favorite ? 'Remove from Starred' : 'Add to Starred'}
      </button>
      <button
        type="button"
        onClick={() => {
          setOpenMenuId(null);
          void handleDuplicate(p);
        }}
        className="w-full px-3.5 py-2 flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
      >
        <Copy className="w-3.5 h-3.5" /> Make a copy
      </button>
      <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
      <button
        type="button"
        onClick={async () => {
          setOpenMenuId(null);
          await exportPresentationToPptx(p.title, p.slides || [], { aspectRatio: p.aspectRatio || '16:9' });
        }}
        className="w-full px-3.5 py-2 flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
      >
        <Download className="w-3.5 h-3.5" /> Download PPTX
      </button>
      <button
        type="button"
        onClick={async () => {
          setOpenMenuId(null);
          await exportPresentationToPdf(p.title, p.slides || [], { aspectRatio: p.aspectRatio || '16:9' });
        }}
        className="w-full px-3.5 py-2 flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
      >
        <Download className="w-3.5 h-3.5" /> Download PDF
      </button>
      <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
      <button
        type="button"
        onClick={async () => {
          setOpenMenuId(null);
          await deletePresentation(p.id);
          setItems((prev) => prev.filter((x) => x.id !== p.id));
        }}
        className="w-full px-3.5 py-2 flex items-center gap-2.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 text-left"
      >
        <Trash2 className="w-3.5 h-3.5" /> Remove
      </button>
    </div>
  );

  return (
    <AppShell title="Slides Library">
      <div className="space-y-5 pb-20">
        {/* Google Slides-style Pill Search Bar */}
        <div className="flex items-center gap-3 bg-[#EEF3FC] dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-full px-4 py-2.5 shadow-2xs">
          <Search className="w-4 h-4 text-slate-500 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Slides"
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none min-w-0"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="p-1 rounded-full text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
              title="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOnlyFav((f) => !f)}
            title={onlyFav ? 'Showing Starred Slides' : 'Filter Starred Slides'}
            className={`p-2 rounded-full transition-colors ${
              onlyFav
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            <Star className={`w-4 h-4 ${onlyFav ? 'fill-current' : ''}`} />
          </button>
          <Link
            to="/my-templates"
            title="Template Folder"
            className="p-2 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <FolderOpen className="w-4 h-4" />
          </Link>
        </div>

        {/* Sort & Grid/List View Toggle Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'updated' | 'title' | 'slides')}
              aria-label="Sort presentations"
              className="text-sm font-medium text-slate-800 dark:text-slate-200 bg-transparent pr-2 py-1 focus:outline-none cursor-pointer"
            >
              <option value="updated">Date opened by me</option>
              <option value="title">Title (A–Z)</option>
              <option value="slides">Slide count</option>
            </select>
            <button
              type="button"
              onClick={() => setSortDesc((d) => !d)}
              title={sortDesc ? 'Descending order' : 'Ascending order'}
              className="w-8 h-8 rounded-full bg-[#E8EEF7] dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition-colors"
            >
              {sortDesc ? <ArrowDown className="w-4 h-4" /> : <ArrowUp className="w-4 h-4" />}
            </button>
            <span className="hidden sm:inline text-xs text-slate-500 ml-1 tabular-nums">
              {filtered.length} {filtered.length === 1 ? 'deck' : 'decks'}
            </span>
          </div>

          <div className="inline-flex items-center p-0.5 bg-[#E8EEF7] dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-full">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="List view"
              className={`px-3.5 py-1.5 rounded-full transition-colors ${
                viewMode === 'list'
                  ? 'bg-slate-700 text-white dark:bg-blue-600'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ListIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              className={`px-3.5 py-1.5 rounded-full transition-colors ${
                viewMode === 'grid'
                  ? 'bg-slate-700 text-white dark:bg-blue-600'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Presentations Grid / List */}
        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-56 bg-slate-100 dark:bg-slate-900 rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 bg-white dark:bg-slate-900 border border-amber-100 dark:border-slate-800 rounded-2xl text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center mb-3 shadow-sm">
              <Presentation className="w-6 h-6" />
            </div>
            <p className="font-display text-base font-bold">No slides yet</p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void handleCreateBlank()}
                className="px-4 py-2 text-xs font-semibold border border-amber-300 dark:border-slate-700 text-amber-700 dark:text-amber-300 rounded-xl hover:bg-amber-50 dark:hover:bg-slate-800"
              >
                New Blank
              </button>
              <Link
                to="/presentation-generator"
                className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-fuchsia-600 hover:opacity-95 rounded-xl"
              >
                Generate with AI
              </Link>
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-start">
            {filtered.map((p) => {
              const isPublished = p.status === 'published';
              const isLifted = activeCardId === p.id;
              const slidesArr = p.slides || [];
              const curIdx = Math.min(slideIdxMap[p.id] || 0, Math.max(0, slidesArr.length - 1));
              const activeSlide = slidesArr[curIdx];

              return (
                <div
                  key={p.id}
                  onClick={() => {
                    if (!isLifted) void handleLiftCard(p.id);
                  }}
                  className={`relative rounded-2xl p-3 flex flex-col gap-3 transition-all duration-200 ease-out ${
                    isLifted
                      ? '-translate-y-2 shadow-2xl shadow-indigo-500/20 bg-white dark:bg-slate-900 border-2 border-indigo-500 z-20'
                      : 'bg-[#F0F4F9] dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 hover:-translate-y-0.5 hover:border-indigo-300 dark:hover:border-slate-700 cursor-pointer'
                  }`}
                >
                  {/* Card Top Header: Deck Icon + Title + Close/Menu */}
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`w-7 h-7 rounded-md shrink-0 flex items-center justify-center mt-0.5 text-white font-bold text-xs ${
                        isPublished ? 'bg-orange-600' : 'bg-amber-500'
                      }`}
                    >
                      {isPublished ? 'P' : <Presentation className="w-4 h-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-[13px] leading-snug text-slate-900 dark:text-slate-100 line-clamp-2">
                        {p.title}
                      </p>
                      {isLifted && (
                        <p className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 mt-0.5">
                          Slide par kisi bhi text ko tap karke edit karein
                        </p>
                      )}
                    </div>
                    {isLifted ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleLowerCard();
                        }}
                        aria-label="Close quick edit"
                        className="p-1.5 -mr-1 rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId((cur) => (cur === p.id ? null : p.id));
                        }}
                        aria-label="Presentation options"
                        className="p-1.5 -mr-1 rounded-full text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 shrink-0"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {openMenuId === p.id && renderCardMenu(p)}

                  {/* Slide Preview (Static thumbnail OR Direct Tap-to-Edit Canvas when lifted) */}
                  <div className="rounded-xl overflow-hidden bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                    {activeSlide ? (
                      isLifted ? (
                        <QuickEditableSlideCanvas
                          slide={activeSlide}
                          aspectRatio={p.aspectRatio || '16:9'}
                          className="border-0"
                          onChangeElementText={(elId, nextText) =>
                            handleQuickTextEdit(p.id, curIdx, elId, nextText)
                          }
                        />
                      ) : (
                        <SlideCanvasPreview
                          slide={activeSlide}
                          aspectRatio={p.aspectRatio || '16:9'}
                          className="border-0"
                        />
                      )
                    ) : (
                      <div className="aspect-video flex items-center justify-center bg-slate-50 dark:bg-slate-950">
                        <div className="w-10 h-10 rounded-lg bg-amber-500/15 text-amber-500 flex items-center justify-center">
                          <Presentation className="w-5 h-5" />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Lifted Card Controls: Slide Switcher + Auto-Save/Save + Full Edit */}
                  {isLifted ? (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800"
                    >
                      {/* Slide Pager */}
                      <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
                        <button
                          type="button"
                          disabled={curIdx === 0}
                          onClick={() =>
                            setSlideIdxMap((m) => ({ ...m, [p.id]: Math.max(0, curIdx - 1) }))
                          }
                          className="p-1 rounded-md text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35"
                          title="Previous slide"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-1.5 text-[11px] font-mono font-semibold tabular-nums">
                          {curIdx + 1}/{Math.max(1, slidesArr.length)}
                        </span>
                        <button
                          type="button"
                          disabled={curIdx >= slidesArr.length - 1}
                          onClick={() =>
                            setSlideIdxMap((m) => ({
                              ...m,
                              [p.id]: Math.min(slidesArr.length - 1, curIdx + 1),
                            }))
                          }
                          className="p-1 rounded-md text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35"
                          title="Next slide"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Save / Auto-save + Full Edit Button */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void flushPendingSave()}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            cardSaveState === 'saved'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : cardSaveState === 'saving'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                                : cardSaveState === 'dirty'
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {cardSaveState === 'saved' ? (
                            <>
                              <Check className="w-3 h-3" /> Saved
                            </>
                          ) : cardSaveState === 'saving' ? (
                            'Saving...'
                          ) : (
                            <>
                              <Save className="w-3 h-3" /> Save
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleOpenFullEditor(p.id, curIdx)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-white bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:opacity-95 shadow-xs whitespace-nowrap"
                        >
                          <Edit3 className="w-3 h-3" />
                          Full Edit
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
                      <span className="truncate">
                        {p.slideCount || slidesArr.length || 0} slides · {p.aspectRatio || '16:9'} · {p.language || 'English'}
                      </span>
                      {p.favorite && <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0" />}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((p) => {
              const isLifted = activeCardId === p.id;
              const slidesArr = p.slides || [];
              const curIdx = Math.min(slideIdxMap[p.id] || 0, Math.max(0, slidesArr.length - 1));
              const activeSlide = slidesArr[curIdx];

              return (
                <div
                  key={p.id}
                  onClick={() => {
                    if (!isLifted) void handleLiftCard(p.id);
                  }}
                  className={`relative transition-all duration-200 ${
                    isLifted
                      ? 'bg-indigo-50/40 dark:bg-slate-800/70 p-4 rounded-xl shadow-lg ring-2 ring-indigo-500/70 -translate-y-0.5 z-10'
                      : 'px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                      <Presentation className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {p.title}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {p.slideCount || slidesArr.length || 0} slides · {p.aspectRatio || '16:9'} · {p.language || 'English'}
                        {p.subject ? ` · ${p.subject}` : ''}
                      </p>
                    </div>
                    {isLifted ? (
                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => void handleOpenFullEditor(p.id, curIdx)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-fuchsia-600"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Full Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleLowerCard()}
                          className="p-1.5 rounded-full text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            await togglePresentationFavorite(p.id, !p.favorite);
                            setItems((prev) =>
                              prev.map((x) => (x.id === p.id ? { ...x, favorite: !p.favorite } : x)),
                            );
                          }}
                          className="p-2 rounded-full text-slate-400 hover:text-amber-500"
                          title="Favorite"
                        >
                          <Star className={`w-4 h-4 ${p.favorite ? 'fill-amber-400 text-amber-500' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId((cur) => (cur === p.id ? null : p.id));
                          }}
                          className="p-2 rounded-full text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                          title="More actions"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                        {openMenuId === p.id && renderCardMenu(p)}
                      </>
                    )}
                  </div>

                  {isLifted && activeSlide && (
                    <div className="mt-3 max-w-xl space-y-2.5" onClick={(e) => e.stopPropagation()}>
                      <p className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                        Slide par kisi bhi text ko tap karke edit karein (Auto-save on hai)
                      </p>
                      <QuickEditableSlideCanvas
                        slide={activeSlide}
                        aspectRatio={p.aspectRatio || '16:9'}
                        className="rounded-xl"
                        onChangeElementText={(elId, nextText) =>
                          handleQuickTextEdit(p.id, curIdx, elId, nextText)
                        }
                      />
                      <div className="flex items-center justify-between">
                        <div className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5">
                          <button
                            type="button"
                            disabled={curIdx === 0}
                            onClick={() =>
                              setSlideIdxMap((m) => ({ ...m, [p.id]: Math.max(0, curIdx - 1) }))
                            }
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2 text-xs font-mono font-semibold tabular-nums">
                            {curIdx + 1}/{Math.max(1, slidesArr.length)}
                          </span>
                          <button
                            type="button"
                            disabled={curIdx >= slidesArr.length - 1}
                            onClick={() =>
                              setSlideIdxMap((m) => ({
                                ...m,
                                [p.id]: Math.min(slidesArr.length - 1, curIdx + 1),
                              }))
                            }
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => void flushPendingSave()}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-emerald-600 text-white"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {cardSaveState === 'saving'
                            ? 'Saving...'
                            : cardSaveState === 'saved'
                              ? 'Saved ✓'
                              : 'Save'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Google Slides-style Bottom-Right Floating Action Button (+) */}
      <div className="fixed bottom-20 lg:bottom-8 right-5 sm:right-8 z-30 flex flex-col items-end gap-2.5">
        {fabOpen && (
          <div className="w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-2 space-y-1 text-sm">
            <button
              type="button"
              disabled={creatingBlank}
              onClick={() => void handleCreateBlank()}
              className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-medium"
            >
              <FilePlus2 className="w-4 h-4 text-amber-500 shrink-0" />
              <span>{creatingBlank ? 'Creating...' : 'New presentation'}</span>
            </button>
            <Link
              to="/presentation-generator"
              onClick={() => setFabOpen(false)}
              className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
            >
              <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Generate with AI</span>
            </Link>
            <Link
              to="/templates"
              onClick={() => setFabOpen(false)}
              className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
            >
              <LayoutTemplate className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Choose template</span>
            </Link>
          </div>
        )}
        <button
          type="button"
          onClick={() => setFabOpen((o) => !o)}
          aria-label="Create new presentation"
          className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 hover:opacity-95 text-white shadow-lg shadow-indigo-500/30 flex items-center justify-center transition-transform active:scale-95"
        >
          <Plus className={`w-6 h-6 transition-transform ${fabOpen ? 'rotate-45' : ''}`} />
        </button>
      </div>

      {/* Rename Presentation Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleRenameSubmit}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Rename presentation</h2>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-transparent border border-slate-300 dark:border-slate-700 rounded-xl focus:border-blue-600 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                Rename
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}

export function MyTemplatesPage() {
  const { user } = useAuth();
  const [templates, setTemplates] = useState<SlideTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    void listUserTemplates(user.uid)
      .then(setTemplates)
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <AppShell
      title="My Custom Templates"
      actions={
        <Link to="/template-studio" className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg">
          Create Template
        </Link>
      }
    >
      {loading ? (
        <div className="h-32 bg-slate-100 dark:bg-slate-900 rounded-xl animate-pulse" />
      ) : templates.length === 0 ? (
        <div className="p-10 bg-white dark:bg-slate-900 border border-rose-100 dark:border-slate-800 rounded-2xl text-center">
          <p className="font-display text-base font-bold">No custom templates yet</p>
          <Link to="/template-studio" className="mt-4 inline-block px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-rose-500 to-pink-600 rounded-xl">
            Open Template Studio
          </Link>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {templates.map((tpl) => {
            const slide = buildSlidesFromSpecs(
              [{ layoutType: 'title', title: tpl.name, subtitle: tpl.category }],
              tpl,
              { subject: tpl.domain },
            )[0];
            return (
              <div key={tpl.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="p-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                  <SlideCanvasPreview slide={slide} aspectRatio={tpl.aspectRatio} className="rounded" />
                </div>
                <div className="p-4 flex items-center justify-between">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">{tpl.category} · {tpl.layouts.length} layouts</p>
                    <p className="font-display text-sm font-semibold truncate">{tpl.name}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link to={`/presentation-generator?template=${tpl.id}`} className="text-xs font-semibold text-blue-600">
                      Use
                    </Link>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteUserTemplate(tpl.id);
                        setTemplates((prev) => prev.filter((t) => t.id !== tpl.id));
                      }}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}

export function DownloadsPage() {
  const { user } = useAuth();
  const [records, setRecords] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    void listDownloads(user.uid)
      .then((d) => setRecords(d as Array<Record<string, unknown>>))
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <AppShell title="Download History">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-sm text-slate-500">Loading export history...</div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No downloads yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Document</th>
                  <th className="px-4 py-3 font-medium">Format</th>
                  <th className="px-4 py-3 font-medium">Dimensions</th>
                  <th className="px-4 py-3 font-medium text-right">Quality Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((r) => (
                  <tr key={String(r.id)}>
                    <td className="px-4 py-3 font-medium">{String(r.title || 'Untitled')}</td>
                    <td className="px-4 py-3 font-mono text-xs">{String(r.format || '')}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{String(r.aspectRatio || '16:9')}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                      {r.qualityScore ? `${String(r.qualityScore)}/100` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export function CreditsPage() {
  const { user, profile, platformConfig } = useAuth();
  const [txs, setTxs] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    void listCreditTransactions(user.uid)
      .then((list) => setTxs(list as Array<Record<string, unknown>>))
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <AppShell
      title="Credits & Usage Ledger"
      actions={
        <Link to="/billing" className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg">
          Upgrade Plan
        </Link>
      }
    >
      <div className="space-y-6">
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            <p className="text-xs text-slate-500">Current Balance</p>
            <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
              {profile?.credits ?? 0}
            </p>
          </div>
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            <p className="text-xs text-slate-500">Active Plan</p>
            <p className="mt-2 font-display text-2xl font-bold capitalize">{profile?.planId || 'free'}</p>
          </div>
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            <p className="text-xs text-slate-500">Rate Summary</p>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              10 MCQs = {platformConfig.creditCosts.mcqPer10} cr · 10 Slides = {platformConfig.creditCosts.slidesPer10} cr · 1 Slide Rewrite = {platformConfig.creditCosts.regenerateSlide} cr
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold">Transaction History</h2>
          </div>
          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading ledger...</div>
          ) : txs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No transactions yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Operation</th>
                    <th className="px-4 py-3 font-medium">Details</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-4 py-3 font-medium text-right">Balance After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {txs.map((t) => (
                    <tr key={String(t.id)}>
                      <td className="px-4 py-3 font-mono text-xs">{String(t.operation || '')}</td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">{String(t.reason || t.type || '')}</td>
                      <td className={`px-4 py-3 text-right font-mono tabular-nums text-xs ${Number(t.amount) < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                        {Number(t.amount) > 0 ? `+${String(t.amount)}` : String(t.amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">{String(t.balanceAfter ?? '')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export function BillingPage() {
  const { profile, platformConfig } = useAuth();
  const [billingNotice, setBillingNotice] = useState('');
  const [busyPlan, setBusyPlan] = useState<string | null>(null);

  const handleUpgrade = async (planId: string) => {
    setBusyPlan(planId);
    setBillingNotice('');
    try {
      const res = await authFetch('/api/billing/create-checkout', {
        method: 'POST',
        body: JSON.stringify({ planId, billingCycle: 'monthly' }),
      });
      const data = await res.json();
      setBillingNotice(data.error || 'Checkout response received.');
    } catch (err) {
      setBillingNotice(err instanceof Error ? err.message : 'Unable to initiate checkout.');
    } finally {
      setBusyPlan(null);
    }
  };

  return (
    <AppShell title="Subscription & Billing">
      <div className="space-y-6">
        {billingNotice && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-3 text-sm text-amber-800 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Payment Gateway Credentials Required</p>
              <p className="mt-1 text-xs leading-relaxed">{billingNotice}</p>
            </div>
          </div>
        )}

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
          {platformConfig.plans.map((plan) => {
            const isCurrent = profile?.planId === plan.id;
            return (
              <div
                key={plan.id}
                className={`p-6 bg-white dark:bg-slate-900 border rounded-xl flex flex-col ${
                  isCurrent ? 'border-blue-600 ring-2 ring-blue-600/20' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <p className="text-xs text-slate-500">{plan.audience}</p>
                <h2 className="mt-1 font-display text-xl font-bold">{plan.name}</h2>
                <p className="mt-3 font-mono text-2xl font-bold tabular-nums">
                  ₹{plan.monthlyPriceInr.toLocaleString('en-IN')}/mo
                </p>
                <p className="text-xs text-blue-600 font-mono mt-1">
                  {plan.monthlyCredits.toLocaleString('en-IN')} credits / month
                </p>
                <ul className="mt-5 space-y-2 text-xs text-slate-600 dark:text-slate-300 flex-1">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-1.5">
                      <Check className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={isCurrent || busyPlan === plan.id}
                  onClick={() => void handleUpgrade(plan.id)}
                  className="mt-6 w-full py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white"
                >
                  {isCurrent ? 'Current Plan' : busyPlan === plan.id ? 'Checking Gateway...' : `Upgrade to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}

export function ProfileSettingsPage({ mode }: { mode: 'profile' | 'settings' }) {
  const { user, profile, refreshProfile, signOutUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [institution, setInstitution] = useState(profile?.institution || '');
  const [preferredLanguage, setPreferredLanguage] = useState<'English' | 'Hindi' | 'Hinglish'>(
    profile?.preferredLanguage || 'English',
  );
  const [saved, setSaved] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setInstitution(profile.institution || '');
      setPreferredLanguage(profile.preferredLanguage || 'English');
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    await updateUserProfile(user.uid, { displayName, institution, preferredLanguage });
    await refreshProfile();
    setSaved('Profile preferences updated.');
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    try {
      await deleteUser(user);
      navigate('/');
    } catch {
      await signOutUser();
      navigate('/login');
    }
  };

  return (
    <AppShell title={mode === 'profile' ? 'User Profile' : 'Account Settings'}>
      <div className="max-w-2xl space-y-6">
        {saved && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-700 dark:text-emerald-300">
            {saved}
          </div>
        )}

        <form onSubmit={handleSave} className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
          <h2 className="font-display text-lg font-semibold">Profile Details</h2>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Email (Verified)</label>
            <input type="text" disabled value={profile?.email || user?.email || ''} className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Display Name</label>
            <input type="text" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full px-3.5 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">School / Coaching Institute / Organization</label>
            <input type="text" value={institution} onChange={(e) => setInstitution(e.target.value)} className="w-full px-3.5 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Default Content Language</label>
            <select value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as 'English' | 'Hindi' | 'Hinglish')} className="w-full px-3.5 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg">
              <option value="English">English</option>
              <option value="Hindi">Hindi (हिन्दी)</option>
              <option value="Hinglish">Hinglish</option>
            </select>
          </div>
          <button type="submit" className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg">
            Save Changes
          </button>
        </form>

        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
          <h2 className="font-display text-lg font-semibold">Appearance</h2>
          <div className="flex gap-3">
            {(['light', 'dark'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTheme(t)}
                className={`px-4 py-2 text-xs font-semibold rounded-lg border capitalize ${
                  theme === t ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {t} Theme
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/50 rounded-xl space-y-3">
          <h2 className="font-display text-base font-semibold text-red-600">Danger Zone — Account Deletion</h2>
          <p className="text-xs text-slate-500">
            Permanently delete your VidyaDeck account session. Recent login may be required by Firebase Auth.
          </p>
          {!confirmDelete ? (
            <button type="button" onClick={() => setConfirmDelete(true)} className="px-4 py-2 text-xs font-semibold text-red-600 border border-red-200 rounded-lg hover:bg-red-50">
              Delete My Account
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => void handleDeleteAccount()} className="px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg">
                Confirm Permanent Deletion
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="text-xs text-slate-500">
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export function HelpSupportPage() {
  const { user, profile } = useAuth();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [tickets, setTickets] = useState<Array<Record<string, unknown>>>([]);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!user) return;
    void listUserSupportTickets(user.uid).then((list) =>
      setTickets(list as Array<Record<string, unknown>>),
    );
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !subject.trim() || !message.trim()) return;
    await createSupportTicket(user.uid, profile?.email || user.email || '', subject, message);
    setSubject('');
    setMessage('');
    setSubmitted(true);
    const updated = await listUserSupportTickets(user.uid);
    setTickets(updated as Array<Record<string, unknown>>);
  };

  return (
    <AppShell title="Help & Support">
      <div className="grid lg:grid-cols-2 gap-8 items-start">
        <form onSubmit={handleSubmit} className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
          <h2 className="font-display text-lg font-semibold">Open a Support Ticket</h2>
          {submitted && <p className="text-xs text-emerald-600">Support ticket submitted.</p>}
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Subject</label>
            <input type="text" required value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full px-3.5 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Describe your issue</label>
            <textarea rows={4} required value={message} onChange={(e) => setMessage(e.target.value)} className="w-full px-3.5 py-2 text-sm bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg" />
          </div>
          <button type="submit" className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg">
            Submit Ticket
          </button>
        </form>

        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
          <h2 className="font-display text-lg font-semibold">Your Tickets</h2>
          {tickets.length === 0 ? (
            <p className="text-sm text-slate-500">No support tickets yet.</p>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => (
                <div key={String(t.id)} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">{String(t.subject || '')}</span>
                    <span className="capitalize text-blue-600">{String(t.status || 'open')}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">{String(t.message || '')}</p>
                  {Boolean(t.adminReply) && (
                    <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-emerald-700 dark:text-emerald-400">
                      Admin Reply: {String(t.adminReply)}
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
