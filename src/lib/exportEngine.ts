import PptxGenJS from 'pptxgenjs';
import { jsPDF } from 'jspdf';
import {
  getCanvasDimensions,
  type AspectRatio,
  type CanonicalSlide,
  type QuestionSetDoc,
} from '../types/canonical.ts';

function cleanHex(color?: string, fallback = '0F172A'): string {
  if (!color) return fallback;
  const cleaned = color.replace('#', '').trim();
  if (cleaned.length === 3) {
    return (
      cleaned[0] + cleaned[0] + cleaned[1] + cleaned[1] + cleaned[2] + cleaned[2]
    ).toUpperCase();
  }
  return cleaned.length === 6 ? cleaned.toUpperCase() : fallback;
}

export interface ExportOptions {
  aspectRatio: AspectRatio;
  selectedSlideIndices?: number[];
  printFriendly?: boolean;
  quality?: 'high' | 'compressed';
}

/**
 * Editable PPTX Export Engine:
 * Translates every element in the canonical slide model into native PowerPoint
 * editable objects (text boxes, vector shapes, native tables, images) — NEVER
 * flattening slides into non-editable screenshots.
 */
export async function exportPresentationToPptx(
  title: string,
  slides: CanonicalSlide[],
  options: ExportOptions,
): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.title = title;
  pptx.author = 'VidyaDeck';
  pptx.subject = 'AI Generated Presentation';

  const dims = getCanvasDimensions(options.aspectRatio);
  if (options.aspectRatio === '4:3') {
    pptx.layout = 'LAYOUT_4x3';
  } else if (options.aspectRatio === 'A4') {
    pptx.defineLayout({ name: 'A4_PORTRAIT', width: dims.pptxW, height: dims.pptxH });
    pptx.layout = 'A4_PORTRAIT';
  } else {
    pptx.layout = 'LAYOUT_WIDE';
  }

  const targetSlides =
    options.selectedSlideIndices && options.selectedSlideIndices.length > 0
      ? slides.filter((_, idx) => options.selectedSlideIndices!.includes(idx))
      : slides;

  const scaleX = dims.pptxW / dims.width;
  const scaleY = dims.pptxH / dims.height;

  for (const slideData of targetSlides) {
    const slide = pptx.addSlide();
    slide.background = {
      color: options.printFriendly ? 'FFFFFF' : cleanHex(slideData.backgroundColor, 'FFFFFF'),
    };

    if (slideData.speakerNotes) {
      slide.addNotes(slideData.speakerNotes);
    }

    const sortedElements = [...slideData.elements].sort(
      (a, b) => (a.zIndex || 0) - (b.zIndex || 0),
    );

    for (const el of sortedElements) {
      const x = Number((el.x * scaleX).toFixed(3));
      const y = Number((el.y * scaleY).toFixed(3));
      const w = Number(Math.max(0.2, el.width * scaleX).toFixed(3));
      const h = Number(Math.max(0.2, el.height * scaleY).toFixed(3));

      if (el.type === 'shape' || el.type === 'line') {
        const shapeName =
          el.shapeType === 'circle'
            ? pptx.ShapeType.ellipse
            : el.shapeType === 'line' || el.type === 'line'
              ? pptx.ShapeType.line
              : el.shapeType === 'rounded'
                ? pptx.ShapeType.roundRect
                : pptx.ShapeType.rect;

        slide.addShape(shapeName, {
          x,
          y,
          w,
          h,
          fill:
            el.type === 'line'
              ? undefined
              : {
                  color: options.printFriendly ? 'F8FAFC' : cleanHex(el.fill, 'F1F5F9'),
                  transparency: el.opacity !== undefined ? Math.round((1 - el.opacity) * 100) : 0,
                },
          line: el.stroke
            ? { color: cleanHex(el.stroke, 'CBD5E1'), pt: el.strokeWidth || 1 }
            : undefined,
          rotate: el.rotation || 0,
        });
      } else if (el.type === 'text') {
        const fontPt = Math.max(9, Math.round((el.fontSize || 18) * 0.72));
        const hasHindi = /[\u0900-\u097F]/.test(el.text || '');
        const dec = el.textDecoration || 'none';
        const formattedText =
          el.listType === 'bullet'
            ? (el.text || '')
                .split('\n')
                .map((l) => (l.trim().startsWith('•') || !l.trim() ? l : `• ${l}`))
                .join('\n')
            : el.listType === 'numbered'
              ? (el.text || '')
                  .split('\n')
                  .map((l, i) => (!l.trim() || /^\d+\.\s/.test(l.trim()) ? l : `${i + 1}. ${l}`))
                  .join('\n')
              : el.text || '';
        slide.addText(formattedText, {
          x,
          y,
          w,
          h,
          fontSize: fontPt,
          fontFace: hasHindi ? 'Mangal' : el.fontFamily || 'Calibri',
          bold: el.fontWeight === '600' || el.fontWeight === '700',
          italic: el.fontStyle === 'italic',
          underline: dec.includes('underline') ? { style: 'sng' } : undefined,
          strike: dec.includes('line-through'),
          superscript: el.scriptVariant === 'superscript',
          subscript: el.scriptVariant === 'subscript',
          highlight: el.highlightColor ? cleanHex(el.highlightColor) : undefined,
          fill: el.fill && !options.printFriendly ? { color: cleanHex(el.fill) } : undefined,
          color: options.printFriendly ? '0F172A' : cleanHex(el.color, '0F172A'),
          align: el.textAlign || 'left',
          valign: el.verticalAlign || 'top',
          hyperlink: el.linkUrl ? { url: el.linkUrl } : undefined,
          margin: 4,
          wrap: true,
          rotate: el.rotation || 0,
        });
      } else if (el.type === 'table' && el.tableRows && el.tableRows.length > 0) {
        const rows = el.tableRows.map((row, rowIdx) =>
          row.map((cell) => ({
            text: cell,
            options: {
              bold: rowIdx === 0,
              fill: {
                color:
                  rowIdx === 0
                    ? cleanHex(el.headerFill, '1D4ED8')
                    : rowIdx % 2 === 0
                      ? 'F8FAFC'
                      : 'FFFFFF',
              },
              color: rowIdx === 0 ? cleanHex(el.headerColor, 'FFFFFF') : '0F172A',
              fontSize: Math.max(9, Math.round((el.fontSize || 16) * 0.68)),
              border: { pt: 0.5, color: 'CBD5E1' },
            },
          })),
        );
        slide.addTable(rows, { x, y, w, h });
      } else if (el.type === 'image' && el.imageUrl) {
        try {
          const resolvedUrl = el.imageUrl.startsWith('/')
            ? `${window.location.origin}${el.imageUrl}`
            : el.imageUrl;
          slide.addImage({
            path: resolvedUrl,
            x,
            y,
            w,
            h,
            rotate: el.rotation || 0,
          });
        } catch {
          // Skip external image failure gracefully without aborting export
        }
      }
    }
  }

  const safeName = title.replace(/[^a-zA-Z0-9\u0900-\u097F _-]/g, '').trim() || 'VidyaDeck_Presentation';
  await pptx.writeFile({ fileName: `${safeName}.pptx` });
}

/**
 * Selectable-Text PDF Export Engine for Presentations
 */
export async function exportPresentationToPdf(
  title: string,
  slides: CanonicalSlide[],
  options: ExportOptions,
): Promise<void> {
  const dims = getCanvasDimensions(options.aspectRatio);
  const orientation = options.aspectRatio === 'A4' ? 'portrait' : 'landscape';
  const pdf = new jsPDF({
    orientation,
    unit: 'pt',
    format: [dims.width * 0.75, dims.height * 0.75],
    compress: options.quality === 'compressed',
  });

  const targetSlides =
    options.selectedSlideIndices && options.selectedSlideIndices.length > 0
      ? slides.filter((_, idx) => options.selectedSlideIndices!.includes(idx))
      : slides;

  const scale = 0.75;

  targetSlides.forEach((slideData, idx) => {
    if (idx > 0) {
      pdf.addPage([dims.width * scale, dims.height * scale], orientation);
    }

    const bgHex = options.printFriendly ? 'FFFFFF' : cleanHex(slideData.backgroundColor, 'FFFFFF');
    const r = parseInt(bgHex.slice(0, 2), 16);
    const g = parseInt(bgHex.slice(2, 4), 16);
    const b = parseInt(bgHex.slice(4, 6), 16);
    pdf.setFillColor(r, g, b);
    pdf.rect(0, 0, dims.width * scale, dims.height * scale, 'F');

    const sorted = [...slideData.elements].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    for (const el of sorted) {
      const x = el.x * scale;
      const y = el.y * scale;
      const w = el.width * scale;
      const h = el.height * scale;

      if (el.type === 'shape') {
        const hex = options.printFriendly ? 'F8FAFC' : cleanHex(el.fill, 'F1F5F9');
        pdf.setFillColor(
          parseInt(hex.slice(0, 2), 16),
          parseInt(hex.slice(2, 4), 16),
          parseInt(hex.slice(4, 6), 16),
        );
        if (el.shapeType === 'rounded') {
          pdf.roundedRect(x, y, w, h, 6, 6, 'F');
        } else {
          pdf.rect(x, y, w, h, 'F');
        }
      } else if (el.type === 'text' && el.text) {
        const fontPt = Math.max(9, (el.fontSize || 18) * scale);
        const hex = options.printFriendly ? '0F172A' : cleanHex(el.color, '0F172A');
        pdf.setTextColor(
          parseInt(hex.slice(0, 2), 16),
          parseInt(hex.slice(2, 4), 16),
          parseInt(hex.slice(4, 6), 16),
        );
        pdf.setFont('helvetica', el.fontWeight === '700' || el.fontWeight === '600' ? 'bold' : 'normal');
        pdf.setFontSize(fontPt);
        const wrapped = pdf.splitTextToSize(el.text, Math.max(40, w));
        const align = el.textAlign || 'left';
        const textX = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
        pdf.text(wrapped, textX, y + fontPt, { align });
      } else if (el.type === 'table' && el.tableRows && el.tableRows.length > 0) {
        const rowH = Math.min(34, h / el.tableRows.length);
        const colCount = el.tableRows[0].length || 1;
        const colW = w / colCount;
        el.tableRows.forEach((row, rIdx) => {
          row.forEach((cell, cIdx) => {
            const cx = x + cIdx * colW;
            const cy = y + rIdx * rowH;
            if (rIdx === 0) {
              const hHex = cleanHex(el.headerFill, '1D4ED8');
              pdf.setFillColor(
                parseInt(hHex.slice(0, 2), 16),
                parseInt(hHex.slice(2, 4), 16),
                parseInt(hHex.slice(4, 6), 16),
              );
              pdf.rect(cx, cy, colW, rowH, 'F');
              pdf.setTextColor(255, 255, 255);
            } else {
              pdf.setDrawColor(203, 213, 225);
              pdf.rect(cx, cy, colW, rowH, 'S');
              pdf.setTextColor(15, 23, 42);
            }
            pdf.setFontSize(10);
            pdf.text(String(cell).slice(0, 48), cx + 6, cy + rowH * 0.62);
          });
        });
      }
    }
  });

  const safeName = title.replace(/[^a-zA-Z0-9\u0900-\u097F _-]/g, '').trim() || 'VidyaDeck_Presentation';
  pdf.save(`${safeName}.pdf`);
}

/**
 * Selectable-Text Question Paper & Separate Answer Key PDF Exporter
 */
export function exportQuestionPaperToPdf(
  paper: QuestionSetDoc,
  includeAnswersOnly: boolean,
): void {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 44;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 48) {
      pdf.addPage();
      y = 52;
    }
  };

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.text(paper.institutionName || 'VidyaDeck Examination Paper', pageW / 2, y, {
    align: 'center',
  });
  y += 20;

  pdf.setFontSize(13);
  pdf.text(
    includeAnswersOnly ? `${paper.title} — Answer Key & Solutions` : paper.title,
    pageW / 2,
    y,
    { align: 'center' },
  );
  y += 18;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  const metaLeft = `${paper.className || ''} · ${paper.subject}${paper.board ? ` (${paper.board})` : ''}`;
  const metaRight = `Max Marks: ${paper.totalMarks || paper.questions.reduce((s, q) => s + q.marks, 0)}  |  Time: ${paper.durationMinutes || 60} mins`;
  pdf.text(metaLeft, margin, y);
  pdf.text(metaRight, pageW - margin, y, { align: 'right' });
  y += 12;
  pdf.setDrawColor(148, 163, 184);
  pdf.line(margin, y, pageW - margin, y);
  y += 18;

  if (!includeAnswersOnly && paper.instructions && paper.instructions.length > 0) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.text('General Instructions:', margin, y);
    y += 14;
    pdf.setFont('helvetica', 'normal');
    paper.instructions.forEach((inst, i) => {
      ensureSpace(16);
      const lines = pdf.splitTextToSize(`${i + 1}. ${inst}`, pageW - margin * 2);
      pdf.text(lines, margin, y);
      y += lines.length * 13;
    });
    y += 8;
  }

  paper.questions.forEach((q, idx) => {
    ensureSpace(64);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10.5);
    const qHeader = `Q${idx + 1}. ${q.questionText}`;
    const qLines = pdf.splitTextToSize(qHeader, pageW - margin * 2 - 48);
    pdf.text(qLines, margin, y);
    pdf.text(`[${q.marks}M]`, pageW - margin, y, { align: 'right' });
    y += qLines.length * 14 + 4;

    if (!includeAnswersOnly && q.options && q.options.length > 0) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      q.options.forEach((opt, oIdx) => {
        ensureSpace(16);
        const label = String.fromCharCode(65 + oIdx);
        const optLines = pdf.splitTextToSize(`   (${label}) ${opt}`, pageW - margin * 2 - 16);
        pdf.text(optLines, margin + 8, y);
        y += optLines.length * 13;
      });
    }

    if (includeAnswersOnly) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      const ansLines = pdf.splitTextToSize(`Answer: ${q.correctAnswer}`, pageW - margin * 2);
      pdf.text(ansLines, margin + 8, y);
      y += ansLines.length * 13 + 2;

      if (q.explanation) {
        pdf.setFont('helvetica', 'normal');
        const expLines = pdf.splitTextToSize(`Explanation: ${q.explanation}`, pageW - margin * 2);
        ensureSpace(expLines.length * 13);
        pdf.text(expLines, margin + 8, y);
        y += expLines.length * 13;
      }
      if (q.markingScheme) {
        pdf.setFont('helvetica', 'italic');
        const msLines = pdf.splitTextToSize(`Marking Scheme: ${q.markingScheme}`, pageW - margin * 2);
        ensureSpace(msLines.length * 13);
        pdf.text(msLines, margin + 8, y);
        y += msLines.length * 13;
      }
    }
    y += 10;
  });

  const suffix = includeAnswersOnly ? '_Answer_Key' : '_Question_Paper';
  const safeName = paper.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60) || 'VidyaDeck_Paper';
  pdf.save(`${safeName}${suffix}.pdf`);
}
