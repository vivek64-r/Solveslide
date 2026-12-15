import React from 'react';
import { getCanvasDimensions, type AspectRatio, type CanonicalSlide } from '../types/canonical.ts';

interface SlideCanvasPreviewProps {
  slide: CanonicalSlide;
  aspectRatio?: AspectRatio;
  className?: string;
  selectedElementId?: string | null;
  onSelectElement?: (id: string) => void;
  interactive?: boolean;
}

export function SlideCanvasPreview({
  slide,
  aspectRatio = '16:9',
  className = '',
  selectedElementId,
  onSelectElement,
  interactive = false,
}: SlideCanvasPreviewProps) {
  const { width, height } = getCanvasDimensions(aspectRatio);
  const sorted = [...slide.elements].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

  return (
    <div
      className={`relative w-full overflow-hidden select-none border border-slate-200 dark:border-slate-800 ${className}`}
      style={{
        aspectRatio: `${width} / ${height}`,
        backgroundColor: slide.backgroundColor || '#FFFFFF',
        backgroundImage: slide.backgroundGradient || undefined,
      }}
    >
      {sorted.map((el) => {
        const leftPct = (el.x / width) * 100;
        const topPct = (el.y / height) * 100;
        const widthPct = (el.width / width) * 100;
        const heightPct = (el.height / height) * 100;
        const isSelected = interactive && selectedElementId === el.id;

        return (
          <div
            key={el.id}
            onClick={(e) => {
              if (!interactive || !onSelectElement) return;
              e.stopPropagation();
              onSelectElement(el.id);
            }}
            style={{
              position: 'absolute',
              left: `${leftPct}%`,
              top: `${topPct}%`,
              width: `${widthPct}%`,
              height: `${heightPct}%`,
              opacity: el.opacity ?? 1,
              transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
              cursor: interactive ? 'pointer' : 'default',
            }}
            className={isSelected ? 'ring-2 ring-blue-600 ring-offset-1' : ''}
          >
            {(el.type === 'shape' || el.type === 'line') && (
              <div
                className="w-full h-full"
                style={{
                  backgroundColor: el.type === 'line' ? el.stroke || '#94A3B8' : el.fill || '#F1F5F9',
                  border:
                    el.type === 'line' || !el.stroke
                      ? undefined
                      : `${el.strokeWidth || 1}px solid ${el.stroke}`,
                  borderRadius:
                    el.shapeType === 'circle'
                      ? '9999px'
                      : el.shapeType === 'rounded'
                        ? `${el.borderRadius ?? 12}px`
                        : `${el.borderRadius ?? 0}px`,
                  boxShadow: el.shadow ? '0 8px 24px rgba(15,23,42,0.12)' : undefined,
                }}
              />
            )}

            {el.type === 'text' && (
              <div
                className="w-full h-full overflow-hidden flex flex-col"
                style={{
                  justifyContent:
                    el.verticalAlign === 'middle'
                      ? 'center'
                      : el.verticalAlign === 'bottom'
                        ? 'flex-end'
                        : 'flex-start',
                  backgroundColor: el.fill || undefined,
                  border: el.stroke ? `${el.strokeWidth || 1}px solid ${el.stroke}` : undefined,
                  borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
                  paddingLeft: `${(el.indentLevel || 0) * 18}px`,
                }}
              >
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
                    fontSize: `clamp(6px, ${((el.fontSize || 18) * (el.scriptVariant && el.scriptVariant !== 'normal' ? 0.72 : 1)) / (width / 100)}cqw, ${el.fontSize || 18}px)`,
                    lineHeight: el.lineHeight || 1.4,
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
                          .map((line) => (line.trim().startsWith('•') || !line.trim() ? line : `• ${line}`))
                          .join('\n')
                      : el.listType === 'numbered'
                        ? (el.text || '')
                            .split('\n')
                            .map((line, i) => (!line.trim() || /^\d+\.\s/.test(line.trim()) ? line : `${i + 1}. ${line}`))
                            .join('\n')
                        : el.text}
                  </span>
                </div>
              </div>
            )}

            {el.type === 'table' && el.tableRows && (
              <table className="w-full h-full border-collapse text-left overflow-hidden">
                <tbody>
                  {el.tableRows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="border border-slate-300/80 px-1.5 py-0.5 align-top"
                          style={{
                            backgroundColor:
                              rIdx === 0
                                ? el.headerFill || '#1D4ED8'
                                : rIdx % 2 === 0
                                  ? '#F8FAFC'
                                  : '#FFFFFF',
                            color: rIdx === 0 ? el.headerColor || '#FFFFFF' : '#0F172A',
                            fontWeight: rIdx === 0 ? 600 : 400,
                            fontSize: 'clamp(6px, 1.1cqw, 14px)',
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

            {el.type === 'image' && el.imageUrl && (
              <img
                src={el.imageUrl}
                alt={el.imageAlt || 'Slide visual'}
                referrerPolicy="no-referrer"
                className="w-full h-full rounded"
                style={{ objectFit: el.objectFit || 'cover' }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
