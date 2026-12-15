import React, { useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlignVerticalDistributeCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Bold,
  ChevronDown,
  ChevronRight,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  Lock,
  Minus,
  Plus,
  RemoveFormatting,
  Strikethrough,
  Subscript,
  Superscript,
  Underline,
  Unlock,
  X,
} from 'lucide-react';
import type { AspectRatio, CanvasElement, CanonicalSlide } from '../types/canonical.ts';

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

const TEXT_COLOR_SWATCHES = [
  '#0F172A',
  '#FFFFFF',
  '#FACC15',
  '#FDE047',
  '#22C55E',
  '#0EA5E9',
  '#2563EB',
  '#7C3AED',
  '#EC4899',
  '#EF4444',
  '#F97316',
  '#64748B',
];

const HIGHLIGHT_SWATCHES = [
  '',
  '#FEF08A',
  '#BBF7D0',
  '#BAE6FD',
  '#FBCFE8',
  '#FED7AA',
  '#DDD6FE',
  '#E2E8F0',
];

const BG_SWATCHES = [
  '#FFFFFF',
  '#F8FAFC',
  '#14532D',
  '#0F172A',
  '#1E293B',
  '#EFF6FF',
  '#FEFCE8',
  '#FDF2F8',
];

interface EditorFormatPanelProps {
  selectedElement: CanvasElement | null;
  currentSlide: CanonicalSlide | undefined;
  aspectRatio: AspectRatio;
  onUpdateElement: (patch: Partial<CanvasElement>) => void;
  onUpdateSlide: (updater: (slide: CanonicalSlide) => CanonicalSlide) => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onClose: () => void;
  isMobileSheet?: boolean;
}

export function EditorFormatPanel({
  selectedElement,
  currentSlide,
  aspectRatio,
  onUpdateElement,
  onUpdateSlide,
  onChangeAspectRatio,
  onClose,
  isMobileSheet = false,
}: EditorFormatPanelProps) {
  const [activeColorPicker, setActiveColorPicker] = useState<'none' | 'text' | 'highlight' | 'fill' | 'stroke'>('none');
  const [shapeSectionOpen, setShapeSectionOpen] = useState(selectedElement?.type === 'shape' || selectedElement?.type === 'line');

  const toggleDecoration = (token: 'underline' | 'line-through') => {
    if (!selectedElement) return;
    const current = selectedElement.textDecoration || 'none';
    const hasU = current.includes('underline');
    const hasS = current.includes('line-through');
    const nextU = token === 'underline' ? !hasU : hasU;
    const nextS = token === 'line-through' ? !hasS : hasS;
    const nextVal: CanvasElement['textDecoration'] =
      nextU && nextS
        ? 'underline line-through'
        : nextU
          ? 'underline'
          : nextS
            ? 'line-through'
            : 'none';
    onUpdateElement({ textDecoration: nextVal });
  };

  const handleClearFormatting = () => {
    if (!selectedElement) return;
    if (selectedElement.type === 'text') {
      onUpdateElement({
        fontFamily: 'Arial',
        fontSize: 22,
        fontWeight: '400',
        fontStyle: 'normal',
        textDecoration: 'none',
        scriptVariant: 'normal',
        highlightColor: '',
        textAlign: 'left',
        verticalAlign: 'top',
        listType: 'none',
        indentLevel: 0,
        lineHeight: 1.25,
        autoFit: 'none',
        fill: '',
        stroke: '',
        strokeWidth: 0,
      });
    } else if (selectedElement.type === 'shape') {
      onUpdateElement({
        fill: '#EFF6FF',
        stroke: '#2563EB',
        strokeWidth: 1,
        borderRadius: 8,
        opacity: 1,
        shadow: false,
        rotation: 0,
      });
    }
  };

  const isBold = selectedElement?.fontWeight === '600' || selectedElement?.fontWeight === '700';
  const isItalic = selectedElement?.fontStyle === 'italic';
  const isUnderline = (selectedElement?.textDecoration || '').includes('underline');
  const isStrike = (selectedElement?.textDecoration || '').includes('line-through');
  const isSuper = selectedElement?.scriptVariant === 'superscript';
  const isSub = selectedElement?.scriptVariant === 'subscript';
  const lineSpacing = Number((selectedElement?.lineHeight ?? 1.25).toFixed(2));

  return (
    <div
      className={`flex flex-col bg-[#EEF3FC] dark:bg-slate-900 text-slate-900 dark:text-slate-100 overflow-hidden ${
        isMobileSheet
          ? 'w-full rounded-t-3xl shadow-2xl border-t border-slate-200 dark:border-slate-700 max-h-[62vh]'
          : 'h-full w-full rounded-2xl border border-slate-200/80 dark:border-slate-800'
      }`}
    >
      {/* Mobile Grab Handle */}
      {isMobileSheet && (
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-400/70 dark:bg-slate-600" />
        </div>
      )}

      {/* Header */}
      <div className="px-5 py-3 flex items-center justify-between shrink-0">
        <h3 className="font-display text-lg font-medium">
          {selectedElement ? 'Format' : 'Slide Format'}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close format panel"
          className="p-1.5 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-4">
        {selectedElement ? (
          <>
            {/* Text Formatting Controls */}
            {selectedElement.type === 'text' && (
              <>
                {/* Font Family + Font Size Row */}
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <select
                      value={selectedElement.fontFamily || 'Arial'}
                      onChange={(e) => onUpdateElement({ fontFamily: e.target.value })}
                      className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-full pl-4 pr-9 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30 truncate"
                    >
                      {FONT_FAMILIES.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateElement({ fontSize: Math.max(10, (selectedElement.fontSize || 20) - 2) })
                      }
                      aria-label="Decrease font size"
                      className="w-9 h-9 rounded-full bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300/80 dark:hover:bg-slate-700 flex items-center justify-center"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-8 text-center text-sm font-mono tabular-nums font-medium">
                      {selectedElement.fontSize || 20}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateElement({ fontSize: Math.min(96, (selectedElement.fontSize || 20) + 2) })
                      }
                      aria-label="Increase font size"
                      className="w-9 h-9 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* B / I / U / S / X² / X₂ Row */}
                <div className="grid grid-cols-6 gap-1">
                  {(
                    [
                      {
                        label: 'Bold',
                        active: isBold,
                        icon: <Bold className="w-4 h-4" />,
                        onClick: () => onUpdateElement({ fontWeight: isBold ? '400' : '700' }),
                      },
                      {
                        label: 'Italic',
                        active: isItalic,
                        icon: <Italic className="w-4 h-4" />,
                        onClick: () => onUpdateElement({ fontStyle: isItalic ? 'normal' : 'italic' }),
                      },
                      {
                        label: 'Underline',
                        active: isUnderline,
                        icon: <Underline className="w-4 h-4" />,
                        onClick: () => toggleDecoration('underline'),
                      },
                      {
                        label: 'Strikethrough',
                        active: isStrike,
                        icon: <Strikethrough className="w-4 h-4" />,
                        onClick: () => toggleDecoration('line-through'),
                      },
                      {
                        label: 'Superscript',
                        active: isSuper,
                        icon: <Superscript className="w-4 h-4" />,
                        onClick: () =>
                          onUpdateElement({ scriptVariant: isSuper ? 'normal' : 'superscript' }),
                      },
                      {
                        label: 'Subscript',
                        active: isSub,
                        icon: <Subscript className="w-4 h-4" />,
                        onClick: () =>
                          onUpdateElement({ scriptVariant: isSub ? 'normal' : 'subscript' }),
                      },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      title={item.label}
                      onClick={item.onClick}
                      className={`h-10 rounded-xl flex items-center justify-center transition-colors ${
                        item.active
                          ? 'bg-[#C2E7FF] dark:bg-blue-600 text-blue-900 dark:text-white'
                          : 'hover:bg-white/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {item.icon}
                    </button>
                  ))}
                </div>

                {/* Text Color & Highlight Color Pills */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveColorPicker((p) => (p === 'text' ? 'none' : 'text'))
                    }
                    className={`px-3.5 py-2.5 rounded-full bg-white dark:bg-slate-800 border flex items-center justify-between text-sm font-medium ${
                      activeColorPicker === 'text'
                        ? 'border-blue-600 ring-2 ring-blue-500/20'
                        : 'border-slate-200/80 dark:border-slate-700'
                    }`}
                  >
                    <span>Text</span>
                    <span
                      className="w-7 h-5 rounded-full border border-slate-300 dark:border-slate-600 shrink-0"
                      style={{ backgroundColor: selectedElement.color || '#0F172A' }}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveColorPicker((p) => (p === 'highlight' ? 'none' : 'highlight'))
                    }
                    className={`px-3.5 py-2.5 rounded-full bg-white dark:bg-slate-800 border flex items-center justify-between text-sm font-medium ${
                      activeColorPicker === 'highlight'
                        ? 'border-blue-600 ring-2 ring-blue-500/20'
                        : 'border-slate-200/80 dark:border-slate-700'
                    }`}
                  >
                    <span className="truncate">Highlight</span>
                    {selectedElement.highlightColor ? (
                      <span
                        className="w-7 h-5 rounded-full border border-slate-300 shrink-0"
                        style={{ backgroundColor: selectedElement.highlightColor }}
                      />
                    ) : (
                      <span className="w-7 h-5 rounded-full border border-slate-300 bg-white relative overflow-hidden shrink-0">
                        <span className="absolute inset-0 block w-[140%] h-[1.5px] bg-red-500 top-1/2 -left-[20%] rotate-[22deg]" />
                      </span>
                    )}
                  </button>
                </div>

                {/* Expandable Color Palette Drawer */}
                {(activeColorPicker === 'text' || activeColorPicker === 'highlight') && (
                  <div className="p-3 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{activeColorPicker === 'text' ? 'Text color' : 'Highlight color'}</span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-blue-600 font-medium">
                        <span>Custom</span>
                        <input
                          type="color"
                          value={
                            activeColorPicker === 'text'
                              ? selectedElement.color || '#0F172A'
                              : selectedElement.highlightColor || '#FEF08A'
                          }
                          onChange={(e) =>
                            onUpdateElement(
                              activeColorPicker === 'text'
                                ? { color: e.target.value }
                                : { highlightColor: e.target.value },
                            )
                          }
                          className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(activeColorPicker === 'text' ? TEXT_COLOR_SWATCHES : HIGHLIGHT_SWATCHES).map(
                        (hex) => (
                          <button
                            key={hex || 'none'}
                            type="button"
                            title={hex || 'None'}
                            onClick={() =>
                              onUpdateElement(
                                activeColorPicker === 'text'
                                  ? { color: hex }
                                  : { highlightColor: hex },
                              )
                            }
                            className="w-7 h-7 rounded-full border border-slate-300 dark:border-slate-600 relative overflow-hidden hover:scale-110 transition-transform"
                            style={{ backgroundColor: hex || '#FFFFFF' }}
                          >
                            {!hex && (
                              <span className="absolute inset-0 block w-[140%] h-[1.5px] bg-red-500 top-1/2 -left-[20%] rotate-45" />
                            )}
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                )}

                {/* Horizontal Alignment Row */}
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      ['left', AlignLeft, 'Align left'],
                      ['center', AlignCenter, 'Align center'],
                      ['right', AlignRight, 'Align right'],
                      ['justify', AlignJustify, 'Justify'],
                    ] as const
                  ).map(([val, Icon, label]) => (
                    <button
                      key={val}
                      type="button"
                      title={label}
                      onClick={() => onUpdateElement({ textAlign: val })}
                      className={`h-10 rounded-xl flex items-center justify-center transition-colors ${
                        (selectedElement.textAlign || 'left') === val
                          ? 'bg-[#C2E7FF] dark:bg-blue-600 text-blue-900 dark:text-white'
                          : 'hover:bg-white/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  ))}
                </div>

                {/* Vertical Alignment + Indent Row */}
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      ['top', AlignVerticalJustifyStart, 'Align top'],
                      ['middle', AlignVerticalDistributeCenter, 'Align middle'],
                      ['bottom', AlignVerticalJustifyEnd, 'Align bottom'],
                    ] as const
                  ).map(([val, Icon, label]) => (
                    <button
                      key={val}
                      type="button"
                      title={label}
                      onClick={() => onUpdateElement({ verticalAlign: val })}
                      className={`h-10 rounded-xl flex items-center justify-center transition-colors ${
                        (selectedElement.verticalAlign || 'top') === val
                          ? 'bg-[#C2E7FF] dark:bg-blue-600 text-blue-900 dark:text-white'
                          : 'hover:bg-white/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  ))}
                  <button
                    type="button"
                    title="Decrease indent"
                    onClick={() =>
                      onUpdateElement({ indentLevel: Math.max(0, (selectedElement.indentLevel || 0) - 1) })
                    }
                    className="h-10 rounded-xl flex items-center justify-center hover:bg-white/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <IndentDecrease className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Increase indent"
                    onClick={() =>
                      onUpdateElement({ indentLevel: Math.min(6, (selectedElement.indentLevel || 0) + 1) })
                    }
                    className="h-10 rounded-xl flex items-center justify-center hover:bg-white/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <IndentIncrease className="w-4 h-4" />
                  </button>
                </div>

                {/* Bulleted & Numbered List Row */}
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateElement({
                        listType: selectedElement.listType === 'bullet' ? 'none' : 'bullet',
                      })
                    }
                    className={`flex-1 py-2 px-3 rounded-full border flex items-center justify-center gap-2 text-xs font-medium ${
                      selectedElement.listType === 'bullet'
                        ? 'bg-[#C2E7FF] border-blue-400 text-blue-900 dark:bg-blue-600 dark:text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-200/80 dark:border-slate-700'
                    }`}
                  >
                    <List className="w-4 h-4" /> Bullets
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateElement({
                        listType: selectedElement.listType === 'numbered' ? 'none' : 'numbered',
                      })
                    }
                    className={`flex-1 py-2 px-3 rounded-full border flex items-center justify-center gap-2 text-xs font-medium ${
                      selectedElement.listType === 'numbered'
                        ? 'bg-[#C2E7FF] border-blue-400 text-blue-900 dark:bg-blue-600 dark:text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-200/80 dark:border-slate-700'
                    }`}
                  >
                    <ListOrdered className="w-4 h-4" /> Numbered
                  </button>
                </div>

                {/* Line Spacing Stepper */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-sm font-medium">Line spacing</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateElement({
                          lineHeight: Math.max(0.8, Number((lineSpacing - 0.15).toFixed(2))),
                        })
                      }
                      aria-label="Decrease line spacing"
                      className="w-9 h-9 rounded-full bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300/80 flex items-center justify-center"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-10 text-center text-sm font-mono tabular-nums">
                      {lineSpacing.toFixed(2).replace(/0$/, '')}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateElement({
                          lineHeight: Math.min(3, Number((lineSpacing + 0.15).toFixed(2))),
                        })
                      }
                      aria-label="Increase line spacing"
                      className="w-9 h-9 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 hover:bg-slate-100 flex items-center justify-center"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Auto-fit Text Dropdown */}
                <div className="relative">
                  <select
                    value={selectedElement.autoFit || 'none'}
                    onChange={(e) =>
                      onUpdateElement({ autoFit: e.target.value as CanvasElement['autoFit'] })
                    }
                    className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-full pl-4 pr-10 py-2.5 text-sm font-medium focus:outline-none"
                  >
                    <option value="none">Auto-fit text: Off</option>
                    <option value="shrink">Auto-fit: Shrink text on overflow</option>
                    <option value="resize">Auto-fit: Resize box to fit text</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                </div>

                {/* Quick Text Content Editor (useful on mobile touchscreens) */}
                <div>
                  <label className="block text-xs text-slate-500 mb-1 px-1">Text content</label>
                  <textarea
                    rows={3}
                    value={selectedElement.text || ''}
                    onChange={(e) => onUpdateElement({ text: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
              </>
            )}

            {/* Image URL Input */}
            {selectedElement.type === 'image' && (
              <div className="space-y-3 bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Image URL or Path</label>
                  <input
                    type="text"
                    value={selectedElement.imageUrl || ''}
                    onChange={(e) => onUpdateElement({ imageUrl: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Image Fit</label>
                  <select
                    value={selectedElement.objectFit || 'cover'}
                    onChange={(e) =>
                      onUpdateElement({ objectFit: e.target.value as 'cover' | 'contain' })
                    }
                    className="w-full px-3 py-2 text-xs bg-transparent border border-slate-200 dark:border-slate-700 rounded-xl"
                  >
                    <option value="cover">Cover (Fill frame)</option>
                    <option value="contain">Contain (Full image)</option>
                  </select>
                </div>
              </div>
            )}

            {/* Table Editor */}
            {selectedElement.type === 'table' && selectedElement.tableRows && (
              <div className="space-y-2.5 bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Table Rows</span>
                  <button
                    type="button"
                    onClick={() => {
                      const cols = selectedElement.tableRows?.[0]?.length || 3;
                      onUpdateElement({
                        tableRows: [
                          ...(selectedElement.tableRows || []),
                          Array.from({ length: cols }, (_, i) => `Cell ${i + 1}`),
                        ],
                      });
                    }}
                    className="text-xs text-blue-600 font-medium hover:underline"
                  >
                    + Add Row
                  </button>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {selectedElement.tableRows.map((row, rIdx) => (
                    <div key={rIdx} className="grid grid-cols-3 gap-1">
                      {row.map((cell, cIdx) => (
                        <input
                          key={cIdx}
                          type="text"
                          value={cell}
                          onChange={(e) => {
                            const copy = selectedElement.tableRows!.map((r) => [...r]);
                            copy[rIdx][cIdx] = e.target.value;
                            onUpdateElement({ tableRows: copy });
                          }}
                          className="px-2 py-1 text-[11px] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Format Shape & Geometry Accordion */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShapeSectionOpen((s) => !s)}
                className="w-full px-4 py-2.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between text-sm font-medium"
              >
                <span>Format shape</span>
                {shapeSectionOpen ? (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                )}
              </button>

              {shapeSectionOpen && (
                <div className="p-3.5 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-slate-500 mb-1">Fill Color</label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={selectedElement.fill || '#FFFFFF'}
                          onChange={(e) => onUpdateElement({ fill: e.target.value })}
                          className="w-8 h-8 rounded cursor-pointer border border-slate-200 dark:border-slate-700"
                        />
                        <button
                          type="button"
                          onClick={() => onUpdateElement({ fill: '' })}
                          className="px-2 py-1 text-[11px] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                        >
                          None
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">Border Color</label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={selectedElement.stroke || '#2563EB'}
                          onChange={(e) =>
                            onUpdateElement({
                              stroke: e.target.value,
                              strokeWidth: selectedElement.strokeWidth || 2,
                            })
                          }
                          className="w-8 h-8 rounded cursor-pointer border border-slate-200 dark:border-slate-700"
                        />
                        <button
                          type="button"
                          onClick={() => onUpdateElement({ stroke: '', strokeWidth: 0 })}
                          className="px-2 py-1 text-[11px] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                        >
                          None
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-slate-500 mb-1">Border Width</label>
                      <input
                        type="number"
                        min={0}
                        max={12}
                        value={selectedElement.strokeWidth ?? 0}
                        onChange={(e) => onUpdateElement({ strokeWidth: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 font-mono bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">Corner Radius</label>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={selectedElement.borderRadius ?? 0}
                        onChange={(e) => onUpdateElement({ borderRadius: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 font-mono bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-500 mb-1">
                      <span>Opacity</span>
                      <span className="font-mono tabular-nums">{Math.round((selectedElement.opacity ?? 1) * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={selectedElement.opacity ?? 1}
                      onChange={(e) => onUpdateElement({ opacity: Number(e.target.value) })}
                      className="w-full accent-blue-600"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100 dark:border-slate-700">
                    {(
                      [
                        ['x', 'X'],
                        ['y', 'Y'],
                        ['width', 'Width'],
                        ['height', 'Height'],
                      ] as const
                    ).map(([field, label]) => (
                      <div key={field}>
                        <label className="block text-[11px] text-slate-500">{label}</label>
                        <input
                          type="number"
                          value={Math.round(selectedElement[field])}
                          onChange={(e) => onUpdateElement({ [field]: Number(e.target.value) })}
                          className="w-full px-2 py-1 font-mono bg-transparent border border-slate-200 dark:border-slate-700 rounded"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500">Rotate (°)</label>
                      <input
                        type="number"
                        value={Math.round(selectedElement.rotation || 0)}
                        onChange={(e) => onUpdateElement({ rotation: Number(e.target.value) })}
                        className="w-full px-2 py-1 font-mono bg-transparent border border-slate-200 dark:border-slate-700 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500">Layer (Z)</label>
                      <input
                        type="number"
                        value={selectedElement.zIndex || 0}
                        onChange={(e) => onUpdateElement({ zIndex: Number(e.target.value) })}
                        className="w-full px-2 py-1 font-mono bg-transparent border border-slate-200 dark:border-slate-700 rounded"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedElement.shadow)}
                        onChange={(e) => onUpdateElement({ shadow: e.target.checked })}
                      />
                      <span>Drop shadow</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => onUpdateElement({ locked: !selectedElement.locked })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      {selectedElement.locked ? (
                        <>
                          <Lock className="w-3 h-3 text-amber-600" /> Locked
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3 h-3" /> Unlocked
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          /* Slide-level Format Controls when no element is selected */
          <div className="space-y-4">
            <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Slide Background</span>
                <input
                  type="color"
                  value={currentSlide?.backgroundColor || '#FFFFFF'}
                  onChange={(e) =>
                    onUpdateSlide((s) => ({
                      ...s,
                      backgroundColor: e.target.value,
                      backgroundGradient: undefined,
                    }))
                  }
                  className="w-8 h-8 rounded-full cursor-pointer border border-slate-300"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {BG_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    title={hex}
                    onClick={() =>
                      onUpdateSlide((s) => ({
                        ...s,
                        backgroundColor: hex,
                        backgroundGradient: undefined,
                      }))
                    }
                    className={`w-7 h-7 rounded-full border transition-transform hover:scale-110 ${
                      currentSlide?.backgroundColor === hex
                        ? 'border-blue-600 ring-2 ring-blue-500/30'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-2">
              <label className="block text-sm font-medium">Slide Aspect Ratio</label>
              <select
                value={aspectRatio}
                onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                <option value="16:9">16:9 Widescreen</option>
                <option value="4:3">4:3 Classroom Projector</option>
                <option value="A4">A4 Document / Print</option>
              </select>
            </div>

            <p className="text-xs text-slate-500 px-1 leading-relaxed">
              Tap or click any text box, shape, table, or image on the slide to format fonts, colors, highlights, alignment, spacing, and shapes.
            </p>
          </div>
        )}
      </div>

      {/* Bottom Clear Formatting CTA (matches Screenshot 1) */}
      {selectedElement && (
        <div className="p-3.5 border-t border-slate-200/80 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={handleClearFormatting}
            className="w-full py-2.5 px-4 rounded-full bg-[#DCE4FA] hover:bg-[#CBD8F8] dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
          >
            <RemoveFormatting className="w-4 h-4" />
            Clear formatting
          </button>
        </div>
      )}
    </div>
  );
}
