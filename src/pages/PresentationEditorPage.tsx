import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalDistributeCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bold,
  Check,
  CheckCircle2,
  Clipboard,
  Copy,
  Download,
  Eye,
  EyeOff,
  Grid,
  Highlighter,
  Image as ImageIcon,
  Italic,
  LayoutGrid,
  Link2,
  List,
  Lock,
  MessageSquare,
  Minus,
  MoreVertical,
  PaintBucket,
  PaintRoller,
  PenLine,
  Play,
  Plus,
  Redo2,
  Save,
  Scissors,
  Shapes,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  SquarePlus,
  Table as TableIcon,
  Trash2,
  Type as TypeIcon,
  Underline,
  Undo2,
  Unlock,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import {
  createNotification,
  getPresentationById,
  logDownloadRecord,
  savePresentation,
} from '../lib/firestoreService.ts';
import { SlideCanvasPreview } from '../components/SlideCanvasPreview.tsx';
import { EditorFormatPanel } from '../components/EditorFormatPanel.tsx';
import {
  analyzePresentationQuality,
  autoFixPresentationIssues,
} from '../lib/qualityChecker.ts';
import {
  exportPresentationToPdf,
  exportPresentationToPptx,
} from '../lib/exportEngine.ts';
import {
  getCanvasDimensions,
  type AspectRatio,
  type CanvasElement,
  type CanonicalSlide,
  type PresentationDoc,
  type QualityReport,
} from '../types/canonical.ts';

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface InteractionState {
  mode: 'move' | 'resize' | 'rotate';
  elId: string;
  handle?: ResizeHandle;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
  centerX?: number;
  centerY?: number;
  origRotation?: number;
  startAngle?: number;
}

const FONT_FAMILIES = [
  'Arial',
  'Plus Jakarta Sans',
  'Bricolage Grotesque',
  'Noto Sans Devanagari',
  'Georgia',
  'Times New Roman',
  'Verdana',
  'JetBrains Mono',
];

const QUICK_BG_COLORS = [
  '#FFFFFF',
  '#14532D',
  '#0F172A',
  '#1E293B',
  '#EFF6FF',
  '#FEFCE8',
  '#F8FAFC',
  '#312E81',
];

export function PresentationEditorPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { user, spendCredits } = useAuth();

  const [docData, setDocData] = useState<PresentationDoc | null>(null);
  const [title, setTitle] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [slides, setSlides] = useState<CanonicalSlide[]>([]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);

  // Clipboards (Element & Slide)
  const [elementClipboard, setElementClipboard] = useState<CanvasElement | null>(null);
  const [slideClipboard, setSlideClipboard] = useState<CanonicalSlide | null>(null);

  // Undo / Redo History
  const [history, setHistory] = useState<CanonicalSlide[][]>([]);
  const [future, setFuture] = useState<CanonicalSlide[][]>([]);

  // Workspace UI Controls
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const [showGrid, setShowGrid] = useState(false);
  const [formatPanelOpen, setFormatPanelOpen] = useState(false);
  const [slideActionMode, setSlideActionMode] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [insertMenuOpen, setInsertMenuOpen] = useState(false);
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [bgMenuOpen, setBgMenuOpen] = useState(false);
  const [aiMenuOpen, setAiMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [addSlideMenuOpen, setAddSlideMenuOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkDraft, setLinkDraft] = useState('');
  const [previewMode, setPreviewMode] = useState(searchParams.get('present') === '1');
  const [qualityModalOpen, setQualityModalOpen] = useState(false);
  const [qualityReport, setQualityReport] = useState<QualityReport | null>(null);
  const [ignoredIssues, setIgnoredIssues] = useState<Set<string>>(new Set());
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'PPTX' | 'PDF' | 'PPTX+PDF'>('PPTX');
  const [printFriendly, setPrintFriendly] = useState(false);
  const [exportQuality, setExportQuality] = useState<'high' | 'compressed'>('high');
  const [exporting, setExporting] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState('');

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const interactionRef = useRef<InteractionState | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    const requestedSlide = Number(searchParams.get('slide') || 0);
    void getPresentationById(id)
      .then((found) => {
        if (!active) return;
        if (found) {
          setDocData(found);
          setTitle(found.title);
          setAspectRatio(found.aspectRatio || '16:9');
          const loadedSlides = found.slides || [];
          setSlides(loadedSlides);
          if (requestedSlide > 0 && requestedSlide < loadedSlides.length) {
            setActiveSlideIdx(requestedSlide);
          }
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load presentation.'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id, searchParams]);

  // Debounced autosave
  useEffect(() => {
    if (!id || saveState !== 'dirty') return;
    const timer = setTimeout(async () => {
      setSaveState('saving');
      try {
        await savePresentation(id, { title, aspectRatio, slides });
        setSaveState('saved');
      } catch (err) {
        console.error('Autosave failed:', err);
        setSaveState('dirty');
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [id, title, aspectRatio, slides, saveState]);

  const closeAllPopovers = useCallback(() => {
    setInsertMenuOpen(false);
    setLayoutMenuOpen(false);
    setBgMenuOpen(false);
    setAiMenuOpen(false);
    setMoreMenuOpen(false);
    setAddSlideMenuOpen(false);
  }, []);

  const commitSlides = useCallback((nextSlides: CanonicalSlide[]) => {
    setSlides((prev) => {
      setHistory((h) => [...h.slice(-24), prev]);
      setFuture([]);
      return nextSlides;
    });
    setSaveState('dirty');
  }, []);

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setFuture((f) => [slides, ...f.slice(0, 24)]);
    setHistory((h) => h.slice(0, -1));
    setSlides(previous);
    setSaveState('dirty');
  }, [history, slides]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setHistory((h) => [...h.slice(-24), slides]);
    setFuture((f) => f.slice(1));
    setSlides(next);
    setSaveState('dirty');
  }, [future, slides]);

  const handleManualSave = async () => {
    if (!id) return;
    setSaveState('saving');
    try {
      await savePresentation(id, { title, aspectRatio, slides });
      setSaveState('saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
      setSaveState('dirty');
    }
  };

  const currentSlide = slides[activeSlideIdx];
  const selectedElement = currentSlide?.elements.find((e) => e.id === selectedElementId) || null;
  const dims = getCanvasDimensions(aspectRatio);

  const updateCurrentSlide = useCallback(
    (updater: (slide: CanonicalSlide) => CanonicalSlide) => {
      setSlides((prev) => {
        const cur = prev[activeSlideIdx];
        if (!cur) return prev;
        setHistory((h) => [...h.slice(-24), prev]);
        setFuture([]);
        return prev.map((s, idx) => (idx === activeSlideIdx ? updater(s) : s));
      });
      setSaveState('dirty');
    },
    [activeSlideIdx],
  );

  const updateSelectedElement = useCallback(
    (patch: Partial<CanvasElement>) => {
      if (!selectedElementId) return;
      updateCurrentSlide((s) => ({
        ...s,
        elements: s.elements.map((e) => (e.id === selectedElementId ? { ...e, ...patch } : e)),
      }));
    },
    [selectedElementId, updateCurrentSlide],
  );

  // Element Clipboard & Layer Operations
  const handleCopyElement = useCallback(() => {
    if (!selectedElement) return;
    setElementClipboard({ ...selectedElement });
  }, [selectedElement]);

  const handleCutElement = useCallback(() => {
    if (!selectedElement) return;
    setElementClipboard({ ...selectedElement });
    updateCurrentSlide((s) => ({
      ...s,
      elements: s.elements.filter((e) => e.id !== selectedElement.id),
    }));
    setSelectedElementId(null);
    setEditingTextId(null);
  }, [selectedElement, updateCurrentSlide]);

  const handlePasteElement = useCallback(() => {
    if (!elementClipboard || !currentSlide) return;
    const pasted: CanvasElement = {
      ...elementClipboard,
      id: uid('el'),
      x: Math.min(dims.width - 80, elementClipboard.x + 28),
      y: Math.min(dims.height - 60, elementClipboard.y + 28),
      zIndex: Math.max(...currentSlide.elements.map((e) => e.zIndex || 0), 0) + 1,
    };
    updateCurrentSlide((s) => ({ ...s, elements: [...s.elements, pasted] }));
    setSelectedElementId(pasted.id);
  }, [elementClipboard, currentSlide, dims.height, dims.width, updateCurrentSlide]);

  const handleDeleteElement = useCallback(() => {
    if (!selectedElement) return;
    updateCurrentSlide((s) => ({
      ...s,
      elements: s.elements.filter((e) => e.id !== selectedElement.id),
    }));
    setSelectedElementId(null);
    setEditingTextId(null);
  }, [selectedElement, updateCurrentSlide]);

  const handleSendToBack = () => {
    if (!selectedElement || !currentSlide) return;
    const minZ = Math.min(...currentSlide.elements.map((e) => e.zIndex || 0), 0);
    updateSelectedElement({ zIndex: minZ - 1 });
  };

  const handleBringToFront = () => {
    if (!selectedElement || !currentSlide) return;
    const maxZ = Math.max(...currentSlide.elements.map((e) => e.zIndex || 0), 0);
    updateSelectedElement({ zIndex: maxZ + 1 });
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (previewMode) {
        if (e.key === 'Escape') setPreviewMode(false);
        if (e.key === 'ArrowRight' || e.key === ' ') {
          setActiveSlideIdx((i) => Math.min(slides.length - 1, i + 1));
        }
        if (e.key === 'ArrowLeft') {
          setActiveSlideIdx((i) => Math.max(0, i - 1));
        }
        return;
      }

      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || editingTextId) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c' && selectedElement) {
        e.preventDefault();
        handleCopyElement();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'x' && selectedElement) {
        e.preventDefault();
        handleCutElement();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v' && elementClipboard) {
        e.preventDefault();
        handlePasteElement();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElement) {
        e.preventDefault();
        handleDeleteElement();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    previewMode,
    slides.length,
    editingTextId,
    selectedElement,
    elementClipboard,
    handleUndo,
    handleRedo,
    handleCopyElement,
    handleCutElement,
    handlePasteElement,
    handleDeleteElement,
  ]);

  // Add elements
  const addElement = (
    type: CanvasElement['type'],
    shapeVariant: CanvasElement['shapeType'] = 'rounded',
  ) => {
    if (!currentSlide) return;
    closeAllPopovers();
    const nextZ = Math.max(...currentSlide.elements.map((e) => e.zIndex || 0), 0) + 1;
    const base: CanvasElement =
      type === 'text'
        ? {
            id: uid('txt'),
            type: 'text',
            x: 160,
            y: 180,
            width: 620,
            height: 110,
            text: 'Double-click to edit text',
            fontSize: 28,
            fontFamily: 'Arial',
            fontWeight: '500',
            color: currentSlide.backgroundColor === '#14532D' || currentSlide.backgroundColor === '#0F172A' ? '#FFFFFF' : '#0F172A',
            textAlign: 'left',
            verticalAlign: 'top',
            lineHeight: 1.25,
            zIndex: nextZ,
          }
        : type === 'line'
          ? {
              id: uid('line'),
              type: 'line',
              shapeType: 'line',
              x: 200,
              y: 350,
              width: 520,
              height: 4,
              stroke: '#2563EB',
              strokeWidth: 4,
              zIndex: nextZ,
            }
          : type === 'shape'
            ? {
                id: uid('shp'),
                type: 'shape',
                shapeType: shapeVariant,
                x: 240,
                y: 220,
                width: shapeVariant === 'circle' ? 220 : 360,
                height: shapeVariant === 'circle' ? 220 : 180,
                fill: '#DBEAFE',
                stroke: '#2563EB',
                strokeWidth: 2,
                borderRadius: shapeVariant === 'rectangle' ? 0 : 16,
                zIndex: nextZ,
              }
            : type === 'table'
              ? {
                  id: uid('tbl'),
                  type: 'table',
                  x: 140,
                  y: 200,
                  width: 820,
                  height: 260,
                  headerFill: '#1D4ED8',
                  headerColor: '#FFFFFF',
                  tableRows: [
                    ['Column 1', 'Column 2', 'Column 3'],
                    ['Row 1 A', 'Row 1 B', 'Row 1 C'],
                    ['Row 2 A', 'Row 2 B', 'Row 2 C'],
                  ],
                  zIndex: nextZ,
                }
              : {
                  id: uid('img'),
                  type: 'image',
                  x: 680,
                  y: 160,
                  width: 480,
                  height: 320,
                  imageUrl: '/src/assets/images/template_science_light_1797243187972.jpg',
                  imageAlt: 'Slide visual',
                  objectFit: 'cover',
                  zIndex: nextZ,
                };

    updateCurrentSlide((s) => ({ ...s, elements: [...s.elements, base] }));
    setSelectedElementId(base.id);
    if (type === 'text') setEditingTextId(base.id);
  };

  // Slide Templates & Layout Operations
  const buildSlideByPreset = (
    preset: 'content' | 'mcq' | 'title' | 'two_column' | 'blank',
    indexNum: number,
  ): CanonicalSlide => {
    const bg = currentSlide?.backgroundColor || '#FFFFFF';
    const isDarkBg = bg === '#14532D' || bg === '#0F172A' || bg === '#1E293B' || bg === '#312E81';
    const fg = isDarkBg ? '#FFFFFF' : '#0F172A';
    const subFg = isDarkBg ? '#FACC15' : '#475569';

    if (preset === 'blank') {
      return { id: uid('slide'), layoutType: 'blank', title: `Slide ${indexNum}`, backgroundColor: bg, elements: [] };
    }
    if (preset === 'title') {
      return {
        id: uid('slide'),
        layoutType: 'title',
        title: `Slide ${indexNum}`,
        backgroundColor: bg,
        elements: [
          { id: uid('txt'), type: 'text', x: 120, y: 220, width: 1040, height: 110, text: 'Presentation Title', fontSize: 48, fontFamily: 'Bricolage Grotesque', fontWeight: '700', color: fg, textAlign: 'center', verticalAlign: 'middle', zIndex: 1 },
          { id: uid('txt'), type: 'text', x: 200, y: 350, width: 880, height: 70, text: 'Subtitle or presenter details', fontSize: 24, fontFamily: 'Plus Jakarta Sans', fontWeight: '400', color: subFg, textAlign: 'center', verticalAlign: 'middle', zIndex: 2 },
        ],
      };
    }
    if (preset === 'mcq') {
      return {
        id: uid('slide'),
        layoutType: 'mcq',
        title: `Question ${indexNum}`,
        backgroundColor: '#14532D',
        elements: [
          { id: uid('txt'), type: 'text', x: 100, y: 120, width: 1080, height: 120, text: `${indexNum}. प्रश्न यहाँ लिखें (Type your question here)?`, fontSize: 32, fontFamily: 'Noto Sans Devanagari', fontWeight: '700', color: '#FFFFFF', textAlign: 'left', lineHeight: 1.35, zIndex: 1 },
          { id: uid('txt'), type: 'text', x: 100, y: 260, width: 1080, height: 80, text: '(A) विकल्प 1      (B) विकल्प 2      (C) विकल्प 3      (D) विकल्प 4', fontSize: 26, fontFamily: 'Noto Sans Devanagari', fontWeight: '600', color: '#FACC15', textAlign: 'left', lineHeight: 1.4, zIndex: 2 },
        ],
      };
    }
    if (preset === 'two_column') {
      return {
        id: uid('slide'),
        layoutType: 'two_column',
        title: `Slide ${indexNum}`,
        backgroundColor: bg,
        elements: [
          { id: uid('txt'), type: 'text', x: 72, y: 56, width: 1136, height: 64, text: 'Comparison / Two Columns', fontSize: 36, fontFamily: 'Bricolage Grotesque', fontWeight: '700', color: fg, zIndex: 1 },
          { id: uid('txt'), type: 'text', x: 72, y: 150, width: 540, height: 460, text: '• Left column point 1\n• Left column point 2\n• Left column point 3', fontSize: 22, fontFamily: 'Plus Jakarta Sans', fontWeight: '400', color: fg, zIndex: 2 },
          { id: uid('txt'), type: 'text', x: 668, y: 150, width: 540, height: 460, text: '• Right column point 1\n• Right column point 2\n• Right column point 3', fontSize: 22, fontFamily: 'Plus Jakarta Sans', fontWeight: '400', color: fg, zIndex: 3 },
        ],
      };
    }
    return {
      id: uid('slide'),
      layoutType: 'content',
      title: `Slide ${indexNum}`,
      backgroundColor: bg,
      elements: [
        { id: uid('txt'), type: 'text', x: 72, y: 64, width: 1136, height: 68, text: `Slide ${indexNum} Heading`, fontSize: 36, fontFamily: 'Bricolage Grotesque', fontWeight: '700', color: fg, zIndex: 1 },
        { id: uid('txt'), type: 'text', x: 72, y: 164, width: 1136, height: 440, text: '• Click to edit bullet points\n• Use the Format panel to change fonts, colors, or lists', fontSize: 24, fontFamily: 'Plus Jakarta Sans', fontWeight: '400', color: subFg, zIndex: 2 },
      ],
    };
  };

  const addSlide = (preset: 'content' | 'mcq' | 'title' | 'two_column' | 'blank' = 'content') => {
    const newSlide = buildSlideByPreset(preset, slides.length + 1);
    const insertAt = activeSlideIdx + 1;
    const next = [...slides.slice(0, insertAt), newSlide, ...slides.slice(insertAt)];
    commitSlides(next);
    setActiveSlideIdx(insertAt);
    setSelectedElementId(null);
    setEditingTextId(null);
    setAddSlideMenuOpen(false);
  };

  const applyLayoutToCurrentSlide = (preset: 'content' | 'mcq' | 'title' | 'two_column' | 'blank') => {
    const fresh = buildSlideByPreset(preset, activeSlideIdx + 1);
    updateCurrentSlide((s) => ({
      ...s,
      layoutType: fresh.layoutType,
      backgroundColor: fresh.backgroundColor,
      elements: fresh.elements,
    }));
    setSelectedElementId(null);
    setLayoutMenuOpen(false);
  };

  const copyActiveSlide = () => {
    if (!currentSlide) return;
    setSlideClipboard({
      ...currentSlide,
      elements: currentSlide.elements.map((e) => ({ ...e })),
    });
  };

  const cutActiveSlide = () => {
    if (!currentSlide || slides.length <= 1) return;
    copyActiveSlide();
    const next = slides.filter((_, idx) => idx !== activeSlideIdx);
    commitSlides(next);
    setActiveSlideIdx(Math.max(0, activeSlideIdx - 1));
    setSlideActionMode(false);
  };

  const pasteSlide = () => {
    if (!slideClipboard) return;
    const pasted: CanonicalSlide = {
      ...slideClipboard,
      id: uid('slide'),
      title: `${slideClipboard.title} (Copy)`,
      elements: slideClipboard.elements.map((e) => ({ ...e, id: uid('el') })),
    };
    const next = [...slides.slice(0, activeSlideIdx + 1), pasted, ...slides.slice(activeSlideIdx + 1)];
    commitSlides(next);
    setActiveSlideIdx(activeSlideIdx + 1);
  };

  const deleteActiveSlide = () => {
    if (slides.length <= 1) return;
    const next = slides.filter((_, idx) => idx !== activeSlideIdx);
    commitSlides(next);
    setActiveSlideIdx(Math.max(0, activeSlideIdx - 1));
    setSelectedElementId(null);
    setSlideActionMode(false);
  };

  const toggleHideActiveSlide = () => {
    updateCurrentSlide((s) => ({ ...s, hidden: !s.hidden }));
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    [next[idx], next[target]] = [next[target], next[idx]];
    commitSlides(next);
    setActiveSlideIdx(target);
  };

  // Single-Slide AI Transformation
  const handleAiSlideAction = async (
    action: 'rewrite' | 'simplify' | 'expand' | 'translate_hindi' | 'translate_english' | 'speaker_notes',
  ) => {
    if (!currentSlide || aiBusy) return;
    const textElements = currentSlide.elements.filter((e) => e.type === 'text');
    if (textElements.length === 0) return;

    setAiBusy(true);
    setAiMenuOpen(false);
    setError('');
    try {
      const res = await authFetch('/api/ai/regenerate-slide', {
        method: 'POST',
        body: JSON.stringify({
          slideTitle: currentSlide.title,
          currentTexts: textElements.map((e) => e.text || ''),
          action,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Slide AI transform failed.');

      await spendCredits(data.creditCost || 1, 'regenerate_slide', `${action}: ${currentSlide.title}`);
      const updatedTexts: string[] = data.updatedTexts || [];

      let textCursor = 0;
      updateCurrentSlide((s) => ({
        ...s,
        speakerNotes: data.speakerNotes || s.speakerNotes,
        elements: s.elements.map((el) => {
          if (el.type === 'text') {
            const replacement = updatedTexts[textCursor];
            textCursor++;
            return replacement !== undefined ? { ...el, text: replacement } : el;
          }
          return el;
        }),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Slide AI update failed.');
    } finally {
      setAiBusy(false);
    }
  };

  // Direct Canvas Manipulation: Move, 8-Handle Resize, and Rotation
  const handlePointerDownElement = (e: React.PointerEvent, el: CanvasElement) => {
    if (editingTextId === el.id) return;
    e.stopPropagation();
    closeAllPopovers();
    setSlideActionMode(false);
    setSelectedElementId(el.id);
    if (el.locked) return;

    interactionRef.current = {
      mode: 'move',
      elId: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
    };
  };

  const handlePointerDownResize = (
    e: React.PointerEvent,
    el: CanvasElement,
    handle: ResizeHandle,
  ) => {
    e.stopPropagation();
    if (el.locked) return;
    interactionRef.current = {
      mode: 'resize',
      elId: el.id,
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
    };
  };

  const handlePointerDownRotate = (e: React.PointerEvent, el: CanvasElement) => {
    e.stopPropagation();
    if (el.locked || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const cx = rect.left + ((el.x + el.width / 2) / dims.width) * rect.width;
    const cy = rect.top + ((el.y + el.height / 2) / dims.height) * rect.height;
    const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
    interactionRef.current = {
      mode: 'rotate',
      elId: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
      centerX: cx,
      centerY: cy,
      origRotation: el.rotation || 0,
      startAngle,
    };
  };

  const handlePointerMoveCanvas = (e: React.PointerEvent) => {
    const act = interactionRef.current;
    if (!act || !canvasRef.current || !currentSlide) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = ((e.clientX - act.startClientX) / rect.width) * dims.width;
    const dy = ((e.clientY - act.startClientY) / rect.height) * dims.height;
    const snap = showGrid ? 16 : 1;

    setSlides((prev) =>
      prev.map((s, idx) => {
        if (idx !== activeSlideIdx) return s;
        return {
          ...s,
          elements: s.elements.map((el) => {
            if (el.id !== act.elId) return el;
            if (act.mode === 'move') {
              return {
                ...el,
                x: Math.max(0, Math.round((act.origX + dx) / snap) * snap),
                y: Math.max(0, Math.round((act.origY + dy) / snap) * snap),
              };
            }
            if (act.mode === 'rotate' && act.centerX !== undefined && act.centerY !== undefined) {
              const curAngle = Math.atan2(e.clientY - act.centerY, e.clientX - act.centerX) * (180 / Math.PI);
              const nextRot = Math.round(((act.origRotation || 0) + (curAngle - (act.startAngle || 0))) % 360);
              return { ...el, rotation: nextRot };
            }
            if (act.mode === 'resize' && act.handle) {
              let x = act.origX;
              let y = act.origY;
              let w = act.origW;
              let h = act.origH;
              if (act.handle.includes('e')) w = Math.max(40, act.origW + dx);
              if (act.handle.includes('s')) h = Math.max(24, act.origH + dy);
              if (act.handle.includes('w')) {
                const nextW = Math.max(40, act.origW - dx);
                x = act.origX + (act.origW - nextW);
                w = nextW;
              }
              if (act.handle.includes('n')) {
                const nextH = Math.max(24, act.origH - dy);
                y = act.origY + (act.origH - nextH);
                h = nextH;
              }
              return {
                ...el,
                x: Math.round(x / snap) * snap,
                y: Math.round(y / snap) * snap,
                width: Math.round(w / snap) * snap,
                height: Math.round(h / snap) * snap,
              };
            }
            return el;
          }),
        };
      }),
    );
    setSaveState('dirty');
  };

  const handlePointerUpCanvas = () => {
    interactionRef.current = null;
  };

  const runQualityCheck = () => {
    closeAllPopovers();
    const report = analyzePresentationQuality(slides, aspectRatio);
    setQualityReport(report);
    setQualityModalOpen(true);
  };

  const handleAutoFix = () => {
    const fixed = autoFixPresentationIssues(slides, aspectRatio);
    commitSlides(fixed);
    setQualityReport(analyzePresentationQuality(fixed, aspectRatio));
  };

  const handleExport = async () => {
    if (!user || !id) return;
    setExporting(true);
    setError('');
    try {
      const visibleSlides = slides.filter((s) => !s.hidden);
      const exportSlides = visibleSlides.length > 0 ? visibleSlides : slides;
      const opts = { aspectRatio, printFriendly, quality: exportQuality };
      if (exportFormat === 'PPTX' || exportFormat === 'PPTX+PDF') {
        await exportPresentationToPptx(title || 'VidyaDeck_Deck', exportSlides, opts);
      }
      if (exportFormat === 'PDF' || exportFormat === 'PPTX+PDF') {
        await exportPresentationToPdf(title || 'VidyaDeck_Deck', exportSlides, opts);
      }
      const report = analyzePresentationQuality(slides, aspectRatio);
      await logDownloadRecord(user.uid, {
        title: title || 'Presentation',
        format: exportFormat,
        sourceType: 'presentation',
        sourceId: id,
        aspectRatio,
        qualityScore: report.score,
      });
      await createNotification(
        user.uid,
        'Export completed',
        `Downloaded "${title}" as ${exportFormat}.`,
        'export',
      );
      setExportModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex items-center justify-center text-sm text-slate-500">
        Loading presentation studio...
      </div>
    );
  }

  if (!docData) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
        <p className="font-display text-xl font-bold">Presentation not found</p>
        <Link to="/my-presentations" className="mt-4 text-sm text-blue-600 hover:underline">
          Back to Slides Library
        </Link>
      </div>
    );
  }

  const isTextSelected = selectedElement?.type === 'text';
  const isBold = selectedElement?.fontWeight === '600' || selectedElement?.fontWeight === '700';
  const isItalic = selectedElement?.fontStyle === 'italic';
  const isUnderline = (selectedElement?.textDecoration || '').includes('underline');

  return (
    <div className="h-screen flex flex-col bg-[#F5F7FB] dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden select-none">
      {/* 1. TOP APP BAR (Normal Mode vs Slide Action Mode like Screenshot 4) */}
      {slideActionMode ? (
        <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSlideActionMode(false)}
              className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
              title="Done"
            >
              <X className="w-5 h-5" />
            </button>
            <span className="font-display text-base font-semibold tabular-nums">
              Slide {activeSlideIdx + 1}
            </span>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <button type="button" onClick={cutActiveSlide} title="Cut slide" className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center">
              <Scissors className="w-4 h-4" />
            </button>
            <button type="button" onClick={copyActiveSlide} title="Copy slide" className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center">
              <Copy className="w-4 h-4" />
            </button>
            <button type="button" onClick={pasteSlide} disabled={!slideClipboard} title="Paste slide" className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 flex items-center justify-center">
              <Clipboard className="w-4 h-4" />
            </button>
            <button type="button" onClick={deleteActiveSlide} disabled={slides.length <= 1} title="Delete slide" className="w-9 h-9 rounded-full hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 disabled:opacity-35 flex items-center justify-center">
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleHideActiveSlide}
              title={currentSlide?.hidden ? 'Unhide slide' : 'Skip / Hide slide'}
              className={`w-9 h-9 rounded-full flex items-center justify-center ${
                currentSlide?.hidden
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <EyeOff className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => moveSlide(activeSlideIdx, -1)} disabled={activeSlideIdx === 0} title="Move slide earlier" className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 flex items-center justify-center">
              <ArrowUp className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => moveSlide(activeSlideIdx, 1)} disabled={activeSlideIdx === slides.length - 1} title="Move slide later" className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 flex items-center justify-center">
              <ArrowDown className="w-4 h-4" />
            </button>
          </div>
        </header>
      ) : (
        <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 z-30">
          {/* Left: Checkmark (when editing) OR Back Arrow + Editable Title */}
          <div className="flex items-center gap-2 min-w-0">
            {selectedElementId || editingTextId ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedElementId(null);
                  setEditingTextId(null);
                  void handleManualSave();
                }}
                title="Done editing & Save"
                className="w-9 h-9 rounded-full bg-[#3F5B99] hover:bg-[#324A80] text-white flex items-center justify-center shrink-0 transition-colors"
              >
                <Check className="w-4 h-4" />
              </button>
            ) : (
              <Link
                to="/my-presentations"
                title="Back to Slides Library"
                className="w-9 h-9 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </Link>
            )}
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setSaveState('dirty');
              }}
              aria-label="Presentation title"
              className="font-display font-medium text-sm sm:text-base bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-600 rounded-lg px-2 py-1 min-w-0 w-32 sm:w-56 md:w-72 truncate focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleManualSave()}
              title="Save changes (Auto-saves every 1.5s)"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                saveState === 'dirty'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : saveState === 'saving'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
              }`}
            >
              {saveState === 'saving' ? (
                <span>Saving...</span>
              ) : saveState === 'dirty' ? (
                <>
                  <Save className="w-3 h-3" />
                  <span>Save</span>
                </>
              ) : (
                <>
                  <Check className="w-3 h-3" />
                  <span className="hidden sm:inline">Auto-saved</span>
                </>
              )}
            </button>
          </div>

          {/* Right: Play, +, Notes, Export/Share Pill, AI Sparkle, More Menu */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewMode(true)}
              title="Present slideshow"
              className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 flex items-center justify-center"
            >
              <Play className="w-4 h-4 fill-current" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = !insertMenuOpen;
                  closeAllPopovers();
                  setInsertMenuOpen(next);
                }}
                title="Insert element"
                className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center"
              >
                <Plus className="w-5 h-5" />
              </button>
              {insertMenuOpen && (
                <div className="absolute right-0 top-11 z-40 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-1.5 text-xs">
                  <button type="button" onClick={() => addElement('text')} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left"><TypeIcon className="w-4 h-4" /> Text box</button>
                  <button type="button" onClick={() => addElement('image')} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left"><ImageIcon className="w-4 h-4" /> Image</button>
                  <button type="button" onClick={() => addElement('shape', 'rounded')} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left"><Square className="w-4 h-4" /> Rounded Shape</button>
                  <button type="button" onClick={() => addElement('shape', 'circle')} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left"><Shapes className="w-4 h-4" /> Circle / Badge</button>
                  <button type="button" onClick={() => addElement('line')} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left"><Minus className="w-4 h-4" /> Line</button>
                  <button type="button" onClick={() => addElement('table')} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left"><TableIcon className="w-4 h-4" /> Table</button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setNotesOpen((n) => !n)}
              title="Speaker notes"
              className={`hidden sm:flex w-9 h-9 rounded-full items-center justify-center ${
                notesOpen
                  ? 'bg-[#D3E3FD] text-blue-900 dark:bg-blue-600 dark:text-white'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              className="px-3.5 py-2 rounded-full bg-[#D3E3FD] hover:bg-[#C2D7FA] dark:bg-blue-600 dark:hover:bg-blue-700 text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = !aiMenuOpen;
                  closeAllPopovers();
                  setAiMenuOpen(next);
                }}
                title="AI Slide Assistant"
                className={`w-9 h-9 rounded-full flex items-center justify-center ${
                  aiMenuOpen || aiBusy
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                <Sparkles className={`w-4 h-4 ${aiBusy ? 'animate-spin' : ''}`} />
              </button>
              {aiMenuOpen && (
                <div className="absolute right-0 top-11 z-40 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-2 text-xs space-y-1">
                  <p className="px-2.5 py-1 text-[11px] font-medium text-slate-500">
                    AI Slide Actions (1 credit)
                  </p>
                  {(
                    [
                      ['rewrite', 'Rewrite & Polish Slide'],
                      ['simplify', 'Simplify Language'],
                      ['expand', 'Expand with Examples'],
                      ['translate_hindi', 'Translate to Hindi (हिन्दी)'],
                      ['translate_english', 'Translate to English'],
                      ['speaker_notes', 'Generate Speaker Notes'],
                    ] as const
                  ).map(([action, label]) => (
                    <button
                      key={action}
                      type="button"
                      disabled={aiBusy}
                      onClick={() => void handleAiSlideAction(action)}
                      className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-medium disabled:opacity-50"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = !moreMenuOpen;
                  closeAllPopovers();
                  setMoreMenuOpen(next);
                }}
                title="More options"
                className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
              {moreMenuOpen && (
                <div className="absolute right-0 top-11 z-40 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-1.5 text-xs space-y-0.5">
                  <button type="button" onClick={() => { closeAllPopovers(); void handleManualSave(); }} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left"><Save className="w-3.5 h-3.5" /> Save now</button>
                  <button type="button" onClick={runQualityCheck} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left"><ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Quality Check</button>
                  <button type="button" onClick={() => { setShowGrid((g) => !g); closeAllPopovers(); }} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left"><Grid className="w-3.5 h-3.5" /> {showGrid ? 'Hide Grid & Snap' : 'Show Grid & Snap'}</button>
                  <button type="button" onClick={() => { setNotesOpen((n) => !n); closeAllPopovers(); }} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left"><MessageSquare className="w-3.5 h-3.5" /> {notesOpen ? 'Hide Speaker Notes' : 'Speaker Notes'}</button>
                  <button type="button" onClick={() => { setSlideActionMode(true); closeAllPopovers(); }} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left"><LayoutGrid className="w-3.5 h-3.5" /> Slide Actions</button>
                </div>
              )}
            </div>
          </div>
        </header>
      )}

      {/* 2. CONTEXTUAL PILL-GROUPED TOOLBAR (Insert Bar vs Text/Element Quick Format Bar) */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 px-3 py-2 flex items-center gap-2 overflow-x-auto shrink-0 z-20">
        {/* Undo / Redo Pill */}
        <div className="inline-flex items-center bg-[#F0F4F9] dark:bg-slate-800 rounded-full p-1 gap-0.5 shrink-0">
          <button type="button" onClick={handleUndo} disabled={history.length === 0} title="Undo (Ctrl+Z)" className="w-8 h-8 rounded-full hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35 flex items-center justify-center">
            <Undo2 className="w-4 h-4" />
          </button>
          <button type="button" onClick={handleRedo} disabled={future.length === 0} title="Redo (Ctrl+Y)" className="w-8 h-8 rounded-full hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35 flex items-center justify-center">
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        {selectedElement ? (
          /* ELEMENT SELECTED -> QUICK FORMAT TOOLBAR (Screenshots 3, 7, 8, 9) */
          <>
            {isTextSelected && (
              <>
                <div className="hidden md:inline-flex items-center bg-[#F0F4F9] dark:bg-slate-800 rounded-full px-2.5 py-1 gap-1.5 shrink-0">
                  <select
                    value={selectedElement.fontFamily || 'Arial'}
                    onChange={(e) => updateSelectedElement({ fontFamily: e.target.value })}
                    aria-label="Font family"
                    className="bg-transparent text-xs font-medium focus:outline-none max-w-[120px] truncate"
                  >
                    {FONT_FAMILIES.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>

                <div className="hidden md:inline-flex items-center bg-[#F0F4F9] dark:bg-slate-800 rounded-full p-1 gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateSelectedElement({ fontSize: Math.max(10, (selectedElement.fontSize || 20) - 2) })}
                    className="w-7 h-7 rounded-full hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center"
                    title="Decrease font size"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-7 text-center text-xs font-mono tabular-nums font-medium">
                    {selectedElement.fontSize || 20}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateSelectedElement({ fontSize: Math.min(96, (selectedElement.fontSize || 20) + 2) })}
                    className="w-7 h-7 rounded-full hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center"
                    title="Increase font size"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="inline-flex items-center bg-[#F0F4F9] dark:bg-slate-800 rounded-full p-1 gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateSelectedElement({ fontWeight: isBold ? '400' : '700' })}
                    title="Bold"
                    className={`w-8 h-8 rounded-full flex items-center justify-center ${isBold ? 'bg-[#C2E7FF] text-blue-900 dark:bg-blue-600 dark:text-white' : 'hover:bg-white dark:hover:bg-slate-700'}`}
                  >
                    <Bold className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSelectedElement({ fontStyle: isItalic ? 'normal' : 'italic' })}
                    title="Italic"
                    className={`w-8 h-8 rounded-full flex items-center justify-center ${isItalic ? 'bg-[#C2E7FF] text-blue-900 dark:bg-blue-600 dark:text-white' : 'hover:bg-white dark:hover:bg-slate-700'}`}
                  >
                    <Italic className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cur = selectedElement.textDecoration || 'none';
                      const hasS = cur.includes('line-through');
                      updateSelectedElement({
                        textDecoration: isUnderline
                          ? hasS ? 'line-through' : 'none'
                          : hasS ? 'underline line-through' : 'underline',
                      });
                    }}
                    title="Underline"
                    className={`w-8 h-8 rounded-full flex items-center justify-center ${isUnderline ? 'bg-[#C2E7FF] text-blue-900 dark:bg-blue-600 dark:text-white' : 'hover:bg-white dark:hover:bg-slate-700'}`}
                  >
                    <Underline className="w-4 h-4" />
                  </button>
                  <label
                    title="Text color"
                    className="w-8 h-8 rounded-full hover:bg-white dark:hover:bg-slate-700 flex flex-col items-center justify-center cursor-pointer relative"
                  >
                    <span className="text-xs font-bold leading-none">A</span>
                    <span className="w-4 h-1 rounded-full mt-0.5" style={{ backgroundColor: selectedElement.color || '#0F172A' }} />
                    <input
                      type="color"
                      value={selectedElement.color || '#0F172A'}
                      onChange={(e) => updateSelectedElement({ color: e.target.value })}
                      className="sr-only"
                    />
                  </label>
                  <label
                    title="Highlight color"
                    className="w-8 h-8 rounded-full hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Highlighter className="w-4 h-4" />
                    <input
                      type="color"
                      value={selectedElement.highlightColor || '#FEF08A'}
                      onChange={(e) => updateSelectedElement({ highlightColor: e.target.value })}
                      className="sr-only"
                    />
                  </label>
                </div>

                <div className="inline-flex items-center bg-[#F0F4F9] dark:bg-slate-800 rounded-full p-1 gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const order: Array<CanvasElement['textAlign']> = ['left', 'center', 'right', 'justify'];
                      const idx = order.indexOf(selectedElement.textAlign || 'left');
                      updateSelectedElement({ textAlign: order[(idx + 1) % order.length] });
                    }}
                    title="Cycle text alignment"
                    className="w-8 h-8 rounded-full hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center"
                  >
                    {selectedElement.textAlign === 'center' ? (
                      <AlignCenter className="w-4 h-4" />
                    ) : selectedElement.textAlign === 'right' ? (
                      <AlignRight className="w-4 h-4" />
                    ) : (
                      <AlignLeft className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const order: Array<CanvasElement['verticalAlign']> = ['top', 'middle', 'bottom'];
                      const idx = order.indexOf(selectedElement.verticalAlign || 'top');
                      updateSelectedElement({ verticalAlign: order[(idx + 1) % order.length] });
                    }}
                    title="Cycle vertical alignment"
                    className="w-8 h-8 rounded-full hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center"
                  >
                    {selectedElement.verticalAlign === 'middle' ? (
                      <AlignVerticalDistributeCenter className="w-4 h-4" />
                    ) : selectedElement.verticalAlign === 'bottom' ? (
                      <AlignVerticalJustifyEnd className="w-4 h-4" />
                    ) : (
                      <AlignVerticalJustifyStart className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedElement({
                        listType: selectedElement.listType === 'bullet' ? 'none' : 'bullet',
                      })
                    }
                    title="Bulleted list"
                    className={`w-8 h-8 rounded-full flex items-center justify-center ${
                      selectedElement.listType === 'bullet'
                        ? 'bg-[#C2E7FF] text-blue-900 dark:bg-blue-600 dark:text-white'
                        : 'hover:bg-white dark:hover:bg-slate-700'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}

            {/* Fill & Border Pill */}
            <div className="inline-flex items-center bg-[#F0F4F9] dark:bg-slate-800 rounded-full p-1 gap-0.5 shrink-0">
              <label title="Fill color" className="w-8 h-8 rounded-full hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer">
                <PaintBucket className="w-4 h-4" />
                <input
                  type="color"
                  value={selectedElement.fill || '#FFFFFF'}
                  onChange={(e) => updateSelectedElement({ fill: e.target.value })}
                  className="sr-only"
                />
              </label>
              <label title="Border color" className="w-8 h-8 rounded-full hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer">
                <PenLine className="w-4 h-4" />
                <input
                  type="color"
                  value={selectedElement.stroke || '#2563EB'}
                  onChange={(e) =>
                    updateSelectedElement({
                      stroke: e.target.value,
                      strokeWidth: selectedElement.strokeWidth || 2,
                    })
                  }
                  className="sr-only"
                />
              </label>
            </div>
          </>
        ) : (
          /* NO ELEMENT SELECTED -> INSERT & LAYOUT TOOLBAR (Screenshots 2, 4, 5, 11) */
          <>
            <div className="inline-flex items-center bg-[#F0F4F9] dark:bg-slate-800 rounded-full p-1 gap-0.5 shrink-0">
              <button type="button" onClick={() => addElement('text')} title="Insert text box" className="w-9 h-8 rounded-full hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center">
                <TypeIcon className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => addElement('image')} title="Insert image" className="w-9 h-8 rounded-full hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center">
                <ImageIcon className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => addElement('shape', 'rounded')} title="Insert shape" className="w-9 h-8 rounded-full hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center">
                <Shapes className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => addElement('line')} title="Insert line" className="w-9 h-8 rounded-full hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center">
                <Minus className="w-4 h-4 -rotate-45" />
              </button>
              <button type="button" onClick={() => addElement('table')} title="Insert table" className="w-9 h-8 rounded-full hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center">
                <TableIcon className="w-4 h-4" />
              </button>
            </div>

            {/* Layout Switcher */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = !layoutMenuOpen;
                  closeAllPopovers();
                  setLayoutMenuOpen(next);
                }}
                title="Change slide layout"
                className="h-10 px-3 rounded-full bg-[#F0F4F9] dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 flex items-center gap-1.5 text-xs font-medium"
              >
                <LayoutGrid className="w-4 h-4" />
                <span className="hidden sm:inline">Layout</span>
              </button>
              {layoutMenuOpen && (
                <div className="absolute left-0 top-12 z-40 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-1.5 text-xs space-y-0.5">
                  <p className="px-2.5 py-1 text-[11px] text-slate-500">Apply Layout</p>
                  {(
                    [
                      ['title', 'Title Slide'],
                      ['content', 'Heading + Bullets'],
                      ['mcq', 'Coaching MCQ Board'],
                      ['two_column', 'Two Columns'],
                      ['blank', 'Blank Canvas'],
                    ] as const
                  ).map(([preset, label]) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyLayoutToCurrentSlide(preset)}
                      className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-medium"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Slide Background Picker (PaintRoller) */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = !bgMenuOpen;
                  closeAllPopovers();
                  setBgMenuOpen(next);
                }}
                title="Slide background color"
                className="h-10 px-3 rounded-full bg-[#F0F4F9] dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 flex items-center gap-1.5 text-xs font-medium"
              >
                <PaintRoller className="w-4 h-4" />
                <span className="hidden sm:inline">Background</span>
              </button>
              {bgMenuOpen && (
                <div className="absolute left-0 top-12 z-40 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">Slide Background</span>
                    <input
                      type="color"
                      value={currentSlide?.backgroundColor || '#FFFFFF'}
                      onChange={(e) =>
                        updateCurrentSlide((s) => ({
                          ...s,
                          backgroundColor: e.target.value,
                          backgroundGradient: undefined,
                        }))
                      }
                      className="w-6 h-6 rounded cursor-pointer border border-slate-300"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {QUICK_BG_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => {
                          updateCurrentSlide((s) => ({
                            ...s,
                            backgroundColor: hex,
                            backgroundGradient: undefined,
                          }));
                          setBgMenuOpen(false);
                        }}
                        className="w-7 h-7 rounded-full border border-slate-300 hover:scale-110 transition-transform"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* Right-pinned Format Panel Toggle (A≡) */}
        <button
          type="button"
          onClick={() => setFormatPanelOpen((o) => !o)}
          title="Open Format Panel"
          className={`ml-auto h-10 px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 transition-colors ${
            formatPanelOpen
              ? 'bg-[#C2E7FF] text-blue-900 dark:bg-blue-600 dark:text-white'
              : 'bg-[#F0F4F9] dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span className="hidden sm:inline">Format</span>
        </button>
      </div>

      {error && (
        <div className="px-4 py-2 bg-red-50 dark:bg-red-950/30 border-b border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center justify-between shrink-0">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* 3. MAIN WORKSPACE: Left Desktop Filmstrip + Center Canvas + Right Desktop Format Panel */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* DESKTOP LEFT SLIDE FILMSTRIP (Screenshots 8, 9, 10, 11) */}
        <aside className="hidden lg:flex w-44 xl:w-48 bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 flex-col shrink-0">
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {slides.map((s, idx) => {
              const isActive = idx === activeSlideIdx;
              return (
                <div key={s.id} className="flex items-start gap-2 group">
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 w-4 pt-1 text-right shrink-0">
                    {idx + 1}
                  </span>
                  <div
                    onClick={() => {
                      setActiveSlideIdx(idx);
                      setSelectedElementId(null);
                      setEditingTextId(null);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setActiveSlideIdx(idx);
                      setSlideActionMode(true);
                    }}
                    className={`relative flex-1 rounded-xl overflow-hidden cursor-pointer border-2 transition-all duration-200 ${
                      isActive
                        ? '-translate-y-1 shadow-lg border-indigo-600 ring-2 ring-indigo-500/25'
                        : 'border-slate-200 dark:border-slate-800 hover:-translate-y-0.5 hover:border-slate-400'
                    }`}
                  >
                    <SlideCanvasPreview slide={s} aspectRatio={aspectRatio} className="border-0" />
                    {s.hidden && (
                      <div className="absolute inset-0 bg-slate-900/45 flex items-center justify-center text-white">
                        <EyeOff className="w-4 h-4" />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveSlideIdx(idx);
                        setSlideActionMode(true);
                      }}
                      title="Slide actions (Cut / Copy / Hide / Delete)"
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 opacity-0 group-hover:opacity-100 flex items-center justify-center shadow-xs transition-opacity"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pinned Bottom Add Slide Button (Screenshots 8–11) */}
          <div className="p-3 border-t border-slate-200/80 dark:border-slate-800 relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setAddSlideMenuOpen((o) => !o);
              }}
              className="w-full py-2.5 rounded-full bg-[#E8EEF7] hover:bg-[#D3E3FD] dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2 text-xs font-semibold transition-colors"
            >
              <SquarePlus className="w-4 h-4" />
              <span>Add Slide</span>
            </button>
            {addSlideMenuOpen && (
              <div className="absolute left-3 bottom-16 z-40 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-1.5 text-xs space-y-0.5">
                <button type="button" onClick={() => addSlide('content')} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-medium">Heading + Bullets</button>
                <button type="button" onClick={() => addSlide('mcq')} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-medium">Coaching MCQ Slide</button>
                <button type="button" onClick={() => addSlide('two_column')} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-medium">Two Columns</button>
                <button type="button" onClick={() => addSlide('title')} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-medium">Title Slide</button>
                <button type="button" onClick={() => addSlide('blank')} className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-medium">Blank Slide</button>
              </div>
            )}
          </div>
        </aside>

        {/* CENTER INTERACTIVE SLIDE STAGE */}
        <section
          className="flex-1 flex flex-col min-w-0 bg-[#F0F4F9] dark:bg-slate-950 overflow-auto"
          onClick={() => {
            closeAllPopovers();
            setSelectedElementId(null);
            setEditingTextId(null);
          }}
        >
          <div className="flex-1 flex flex-col items-center justify-center p-3 sm:p-6 lg:p-8 min-h-0">
            <div className="w-full max-w-5xl relative">
              {/* FLOATING CONTEXT PILL ABOVE SELECTED ELEMENT (Screenshots 3 & 9) */}
              {selectedElement && !editingTextId && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mb-2.5 flex justify-center"
                >
                  <div className="inline-flex items-center gap-0.5 sm:gap-1 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-full shadow-lg px-2 py-1 text-xs font-medium overflow-x-auto max-w-full">
                    {selectedElement.type === 'text' && (
                      <button
                        type="button"
                        onClick={() => setEditingTextId(selectedElement.id)}
                        className="px-2.5 py-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-blue-600 font-semibold whitespace-nowrap"
                      >
                        Edit text
                      </button>
                    )}
                    <button type="button" onClick={handleCutElement} className="px-2.5 py-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap">
                      Cut
                    </button>
                    <button type="button" onClick={handleCopyElement} className="px-2.5 py-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap">
                      Copy
                    </button>
                    <button
                      type="button"
                      disabled={!elementClipboard}
                      onClick={handlePasteElement}
                      className="px-2.5 py-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 whitespace-nowrap"
                    >
                      Paste
                    </button>
                    <button type="button" onClick={handleDeleteElement} className="px-2.5 py-1.5 rounded-full hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 whitespace-nowrap">
                      Delete
                    </button>
                    <button type="button" onClick={handleSendToBack} className="px-2.5 py-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap">
                      Send to back
                    </button>
                    <button type="button" onClick={handleBringToFront} className="hidden sm:inline-block px-2.5 py-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap">
                      Bring front
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLinkDraft(selectedElement.linkUrl || '');
                        setLinkModalOpen(true);
                      }}
                      className="px-2.5 py-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Insert link</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSelectedElement({ locked: !selectedElement.locked })}
                      title={selectedElement.locked ? 'Unlock' : 'Lock'}
                      className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {selectedElement.locked ? <Lock className="w-3.5 h-3.5 text-amber-600" /> : <Unlock className="w-3.5 h-3.5 text-slate-500" />}
                    </button>
                  </div>
                </div>
              )}

              {/* INTERACTIVE CANVAS STAGE */}
              {currentSlide && (
                <div
                  ref={canvasRef}
                  onPointerMove={handlePointerMoveCanvas}
                  onPointerUp={handlePointerUpCanvas}
                  onPointerLeave={handlePointerUpCanvas}
                  className="relative w-full shadow-md rounded-lg overflow-hidden border border-slate-300/80 dark:border-slate-700 touch-none"
                  style={{
                    containerType: 'inline-size',
                    aspectRatio: `${dims.width} / ${dims.height}`,
                    backgroundColor: currentSlide.backgroundColor || '#FFFFFF',
                    backgroundImage: showGrid
                      ? 'linear-gradient(to right, rgba(37,99,235,0.1) 1px, transparent 1px), linear-gradient(to bottom, rgba(37,99,235,0.1) 1px, transparent 1px)'
                      : currentSlide.backgroundGradient,
                    backgroundSize: showGrid ? '32px 32px' : undefined,
                  }}
                >
                  {[...currentSlide.elements]
                    .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))
                    .map((el) => {
                      const isSelected = selectedElementId === el.id;
                      const isEditingThis = editingTextId === el.id;
                      return (
                        <div
                          key={el.id}
                          onPointerDown={(e) => handlePointerDownElement(e, el)}
                          onDoubleClick={(e) => {
                            if (el.type === 'text' && !el.locked) {
                              e.stopPropagation();
                              setSelectedElementId(el.id);
                              setEditingTextId(el.id);
                            }
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (selectedElementId === el.id && el.type === 'text' && !el.locked) {
                              setEditingTextId(el.id);
                            } else {
                              setSelectedElementId(el.id);
                            }
                          }}
                          style={{
                            position: 'absolute',
                            left: `${(el.x / dims.width) * 100}%`,
                            top: `${(el.y / dims.height) * 100}%`,
                            width: `${(el.width / dims.width) * 100}%`,
                            height: `${(el.height / dims.height) * 100}%`,
                            opacity: el.opacity ?? 1,
                            transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                            cursor: isEditingThis ? 'text' : el.locked ? 'not-allowed' : 'move',
                          }}
                          className={
                            isSelected
                              ? 'outline-2 outline-[#5A78C2] outline-offset-0'
                              : 'hover:outline-1 hover:outline-blue-400/70'
                          }
                        >
                          {/* Shapes & Lines */}
                          {(el.type === 'shape' || el.type === 'line') && (
                            <div
                              className="w-full h-full"
                              style={{
                                backgroundColor:
                                  el.type === 'line' ? el.stroke || '#94A3B8' : el.fill || '#F1F5F9',
                                border:
                                  el.stroke && el.type !== 'line'
                                    ? `${el.strokeWidth || 1}px solid ${el.stroke}`
                                    : undefined,
                                borderRadius:
                                  el.shapeType === 'circle'
                                    ? '9999px'
                                    : `${el.borderRadius ?? 8}px`,
                                boxShadow: el.shadow ? '0 8px 24px rgba(15,23,42,0.16)' : undefined,
                              }}
                            />
                          )}

                          {/* Text Element (Display or Inline Editable Textarea) */}
                          {el.type === 'text' && (
                            <div
                              className="w-full h-full flex flex-col overflow-hidden"
                              style={{
                                justifyContent:
                                  el.verticalAlign === 'middle'
                                    ? 'center'
                                    : el.verticalAlign === 'bottom'
                                      ? 'flex-end'
                                      : 'flex-start',
                                backgroundColor: el.fill || undefined,
                                border: el.stroke
                                  ? `${el.strokeWidth || 1}px solid ${el.stroke}`
                                  : undefined,
                                borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
                                paddingLeft: `${(el.indentLevel || 0) * 18}px`,
                              }}
                            >
                              {isEditingThis ? (
                                <textarea
                                  autoFocus
                                  value={el.text || ''}
                                  onClick={(e) => e.stopPropagation()}
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onChange={(e) => updateSelectedElement({ text: e.target.value })}
                                  className="w-full h-full bg-transparent resize-none focus:outline-none select-text"
                                  style={{
                                    color: el.color || '#0F172A',
                                    fontFamily: el.fontFamily
                                      ? `"${el.fontFamily}", "Noto Sans Devanagari", sans-serif`
                                      : undefined,
                                    fontWeight: el.fontWeight || '400',
                                    fontStyle: el.fontStyle || 'normal',
                                    textDecoration: el.textDecoration || 'none',
                                    textAlign: el.textAlign || 'left',
                                    fontSize: `clamp(10px, ${(el.fontSize || 18) / (dims.width / 100)}cqw, ${el.fontSize || 18}px)`,
                                    lineHeight: el.lineHeight || 1.35,
                                  }}
                                />
                              ) : (
                                <div
                                  className="w-full whitespace-pre-wrap break-words"
                                  style={{
                                    color: el.color || '#0F172A',
                                    fontFamily: el.fontFamily
                                      ? `"${el.fontFamily}", "Noto Sans Devanagari", sans-serif`
                                      : undefined,
                                    fontWeight: el.fontWeight || '400',
                                    fontStyle: el.fontStyle || 'normal',
                                    textDecoration: el.textDecoration || 'none',
                                    textAlign: el.textAlign || 'left',
                                    fontSize: `clamp(10px, ${((el.fontSize || 18) * (el.scriptVariant && el.scriptVariant !== 'normal' ? 0.72 : 1)) / (dims.width / 100)}cqw, ${el.fontSize || 18}px)`,
                                    lineHeight: el.lineHeight || 1.35,
                                    verticalAlign:
                                      el.scriptVariant === 'superscript'
                                        ? 'super'
                                        : el.scriptVariant === 'subscript'
                                          ? 'sub'
                                          : 'baseline',
                                  }}
                                >
                                  <span
                                    style={{
                                      backgroundColor: el.highlightColor || undefined,
                                      padding: el.highlightColor ? '0 3px' : undefined,
                                      borderRadius: el.highlightColor ? '2px' : undefined,
                                    }}
                                  >
                                    {el.listType === 'bullet'
                                      ? (el.text || '')
                                          .split('\n')
                                          .map((line) =>
                                            line.trim().startsWith('•') || !line.trim()
                                              ? line
                                              : `• ${line}`,
                                          )
                                          .join('\n')
                                      : el.listType === 'numbered'
                                        ? (el.text || '')
                                            .split('\n')
                                            .map((line, i) =>
                                              !line.trim() || /^\d+\.\s/.test(line.trim())
                                                ? line
                                                : `${i + 1}. ${line}`,
                                            )
                                            .join('\n')
                                        : el.text}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Table Element */}
                          {el.type === 'table' && el.tableRows && (
                            <table className="w-full h-full border-collapse text-left text-xs">
                              <tbody>
                                {el.tableRows.map((row, rIdx) => (
                                  <tr key={rIdx}>
                                    {row.map((cell, cIdx) => (
                                      <td
                                        key={cIdx}
                                        className="border border-slate-300 px-2 py-1"
                                        style={{
                                          backgroundColor:
                                            rIdx === 0 ? el.headerFill || '#1D4ED8' : '#FFFFFF',
                                          color: rIdx === 0 ? el.headerColor || '#FFFFFF' : '#0F172A',
                                          fontWeight: rIdx === 0 ? 600 : 400,
                                        }}
                                      >
                                        {cell}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}

                          {/* Image Element */}
                          {el.type === 'image' && el.imageUrl && (
                            <img
                              src={el.imageUrl}
                              alt={el.imageAlt || 'Visual'}
                              referrerPolicy="no-referrer"
                              className="w-full h-full rounded pointer-events-none"
                              style={{ objectFit: el.objectFit || 'cover' }}
                            />
                          )}

                          {/* GOOGLE SLIDES 8 CIRCULAR RESIZE HANDLES + TOP ROTATION HANDLE */}
                          {isSelected && !el.locked && (
                            <>
                              {/* Rotation Stem + Top Circular Handle */}
                              <div className="absolute left-1/2 -top-7 -translate-x-1/2 flex flex-col items-center pointer-events-none">
                                <button
                                  type="button"
                                  onPointerDown={(e) => handlePointerDownRotate(e, el)}
                                  title="Drag to rotate"
                                  className="w-3.5 h-3.5 rounded-full bg-[#4A68B0] border-2 border-white shadow cursor-grab active:cursor-grabbing pointer-events-auto"
                                />
                                <div className="w-0.5 h-3.5 bg-[#4A68B0]" />
                              </div>

                              {(
                                [
                                  ['nw', '-top-1.5 -left-1.5 cursor-nwse-resize'],
                                  ['n', '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize'],
                                  ['ne', '-top-1.5 -right-1.5 cursor-nesw-resize'],
                                  ['e', 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize'],
                                  ['se', '-bottom-1.5 -right-1.5 cursor-nwse-resize'],
                                  ['s', '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize'],
                                  ['sw', '-bottom-1.5 -left-1.5 cursor-nesw-resize'],
                                  ['w', 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize'],
                                ] as const
                              ).map(([handle, posClass]) => (
                                <button
                                  key={handle}
                                  type="button"
                                  aria-label={`Resize ${handle}`}
                                  onPointerDown={(e) => handlePointerDownResize(e, el, handle)}
                                  className={`absolute w-3.5 h-3.5 rounded-full bg-[#4A68B0] border-2 border-white shadow ${posClass}`}
                                />
                              ))}
                            </>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}

              {/* Collapsible Speaker Notes Tray */}
              {notesOpen && currentSlide && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mt-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 shadow-xs"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Speaker Notes (exported natively into PowerPoint)
                    </label>
                    <button type="button" onClick={() => setNotesOpen(false)} className="text-slate-400 hover:text-slate-600">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={currentSlide.speakerNotes || ''}
                    onChange={(e) => updateCurrentSlide((s) => ({ ...s, speakerNotes: e.target.value }))}
                    placeholder="Add presenter talking points or teaching notes..."
                    className="w-full text-xs bg-transparent focus:outline-none resize-none select-text"
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* DESKTOP RIGHT FORMAT PANEL (Screenshot 10) */}
        {formatPanelOpen && (
          <aside className="hidden lg:block w-80 xl:w-[340px] p-3 bg-[#F0F4F9] dark:bg-slate-950 shrink-0 overflow-hidden">
            <EditorFormatPanel
              selectedElement={selectedElement}
              currentSlide={currentSlide}
              aspectRatio={aspectRatio}
              onUpdateElement={updateSelectedElement}
              onUpdateSlide={updateCurrentSlide}
              onChangeAspectRatio={(r) => {
                setAspectRatio(r);
                setSaveState('dirty');
              }}
              onClose={() => setFormatPanelOpen(false)}
            />
          </aside>
        )}
      </div>

      {/* 4. MOBILE / TABLET BOTTOM HORIZONTAL SLIDE FILMSTRIP + FLOATING ADD SLIDE (Screenshots 2–5, 7) */}
      <div className="lg:hidden bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 py-2.5 flex items-center gap-2 shrink-0 relative z-20">
        <div className="flex-1 flex items-center gap-2.5 overflow-x-auto pr-14">
          {slides.map((s, idx) => {
            const isActive = idx === activeSlideIdx;
            return (
              <div
                key={s.id}
                onClick={() => {
                  setActiveSlideIdx(idx);
                  setSelectedElementId(null);
                  setEditingTextId(null);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setActiveSlideIdx(idx);
                  setSlideActionMode(true);
                }}
                className="shrink-0 w-24 space-y-1 cursor-pointer"
              >
                <div
                  className={`relative rounded-lg overflow-hidden border-2 transition-all duration-200 ${
                    isActive
                      ? '-translate-y-1.5 shadow-md border-indigo-600 ring-2 ring-indigo-500/25'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <SlideCanvasPreview slide={s} aspectRatio={aspectRatio} className="border-0" />
                  {s.hidden && (
                    <div className="absolute inset-0 bg-slate-900/45 flex items-center justify-center text-white">
                      <EyeOff className="w-3.5 h-3.5" />
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {idx + 1}
                  </span>
                  {isActive && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSlideActionMode((m) => !m);
                      }}
                      className="text-[10px] text-blue-600 font-medium"
                    >
                      Actions
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Floating Add Slide Pill on Right Edge of Filmstrip */}
        <button
          type="button"
          onClick={() => addSlide('content')}
          title="Add new slide"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 w-12 h-16 rounded-2xl bg-[#E2ECFD] hover:bg-[#D3E3FD] dark:bg-blue-600 text-slate-800 dark:text-white shadow-md flex items-center justify-center"
        >
          <SquarePlus className="w-5 h-5" />
        </button>
      </div>

      {/* 5. MOBILE / TABLET FORMAT BOTTOM SHEET (Screenshots 1 & 2) */}
      {formatPanelOpen && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-40">
          <EditorFormatPanel
            selectedElement={selectedElement}
            currentSlide={currentSlide}
            aspectRatio={aspectRatio}
            onUpdateElement={updateSelectedElement}
            onUpdateSlide={updateCurrentSlide}
            onChangeAspectRatio={(r) => {
              setAspectRatio(r);
              setSaveState('dirty');
            }}
            onClose={() => setFormatPanelOpen(false)}
            isMobileSheet
          />
        </div>
      )}

      {/* INSERT LINK MODAL */}
      {linkModalOpen && selectedElement && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">Insert Link</h2>
              <button type="button" onClick={() => setLinkModalOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="url"
              value={linkDraft}
              onChange={(e) => setLinkDraft(e.target.value)}
              placeholder="https://example.com"
              className="w-full px-3.5 py-2.5 text-sm bg-transparent border border-slate-300 dark:border-slate-700 rounded-xl focus:border-blue-600 focus:outline-none select-text"
            />
            <div className="flex justify-between items-center">
              {selectedElement.linkUrl ? (
                <button
                  type="button"
                  onClick={() => {
                    updateSelectedElement({ linkUrl: '' });
                    setLinkModalOpen(false);
                  }}
                  className="text-xs text-red-600 hover:underline"
                >
                  Remove link
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setLinkModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateSelectedElement({ linkUrl: linkDraft.trim() });
                    setLinkModalOpen(false);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FULLSCREEN PRESENT MODE */}
      {previewMode && currentSlide && (
        <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-8">
          <div className="w-full max-w-6xl flex items-center justify-between text-white mb-4">
            <span className="text-sm font-medium truncate">
              {title} — Slide {activeSlideIdx + 1} / {slides.length}
            </span>
            <button
              type="button"
              onClick={() => setPreviewMode(false)}
              className="px-3.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 rounded-full"
            >
              Exit Present (Esc)
            </button>
          </div>
          <div
            className="w-full max-w-6xl cursor-pointer"
            onClick={() => setActiveSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
          >
            <SlideCanvasPreview slide={currentSlide} aspectRatio={aspectRatio} className="rounded-xl border-slate-800" />
          </div>
          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              disabled={activeSlideIdx === 0}
              onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
              className="px-5 py-2 text-xs font-medium text-white bg-slate-800 hover:bg-slate-700 rounded-full disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={activeSlideIdx === slides.length - 1}
              onClick={() => setActiveSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
              className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-full disabled:opacity-40"
            >
              Next Slide
            </button>
          </div>
        </div>
      )}

      {/* PRESENTATION QUALITY CHECKER MODAL */}
      {qualityModalOpen && qualityReport && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="max-w-xl w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 max-h-[85vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold">Presentation Quality Report</h2>
                <p className="text-xs text-slate-500">{qualityReport.advisoryNote}</p>
              </div>
              <button type="button" onClick={() => setQualityModalOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">Automated Layout & Contrast Check</p>
                <p className="font-mono text-2xl font-bold tabular-nums text-blue-600">
                  {qualityReport.score}/100
                </p>
              </div>
              {qualityReport.issues.some((i) => i.autoFixable) && (
                <button
                  type="button"
                  onClick={handleAutoFix}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  Auto-Fix All Issues
                </button>
              )}
            </div>

            {qualityReport.issues.filter((i) => !ignoredIssues.has(i.id)).length === 0 ? (
              <div className="p-6 text-center text-sm text-emerald-700 dark:text-emerald-400 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-6 h-6" />
                <span>All automated layout, margin, contrast, and overflow checks passed.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {qualityReport.issues
                  .filter((i) => !ignoredIssues.has(i.id))
                  .map((issue) => (
                    <div
                      key={issue.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">
                            Slide {issue.slideIndex + 1} · {issue.code}
                          </p>
                          <p className="text-slate-600 dark:text-slate-400 mt-0.5">{issue.message}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSlideIdx(issue.slideIndex);
                            if (issue.elementId) setSelectedElementId(issue.elementId);
                            setQualityModalOpen(false);
                          }}
                          className="text-blue-600 font-medium hover:underline"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => setIgnoredIssues((prev) => new Set([...prev, issue.id]))}
                          className="text-slate-400 hover:text-slate-600"
                        >
                          Ignore
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* EXPORT MODAL */}
      {exportModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Export Presentation</h2>
              <button type="button" onClick={() => setExportModalOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-500 mb-1.5">Export Format</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['PPTX', 'PDF', 'PPTX+PDF'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setExportFormat(fmt)}
                      className={`py-2.5 font-semibold rounded-xl border ${
                        exportFormat === fmt
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-500 mb-1">Output Quality</label>
                <select
                  value={exportQuality}
                  onChange={(e) => setExportQuality(e.target.value as 'high' | 'compressed')}
                  className="w-full px-3 py-2 bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
                >
                  <option value="high">High Resolution (Classroom / Projector)</option>
                  <option value="compressed">Compressed (Easy WhatsApp / Email Share)</option>
                </select>
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printFriendly}
                  onChange={(e) => setPrintFriendly(e.target.checked)}
                />
                <span>Print-friendly white background (saves printer ink)</span>
              </label>

              <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
                PPTX exports preserve every text box, font style, color, shape, table, hyperlink, and speaker note as native editable PowerPoint objects.
              </p>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  setExportModalOpen(false);
                  runQualityCheck();
                }}
                className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
              >
                <Eye className="w-3.5 h-3.5" /> Run Quality Check
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport()}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                {exporting ? 'Exporting...' : `Download ${exportFormat}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
