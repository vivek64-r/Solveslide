import type {
  CanvasElement,
  CanonicalSlide,
  SlideLayoutType,
  SlideTemplate,
} from '../types/canonical.ts';

export interface StructuredSlideSpec {
  layoutType: SlideLayoutType;
  title: string;
  subtitle?: string;
  body?: string;
  bullets?: string[];
  leftColumn?: string;
  rightColumn?: string;
  question?: string;
  options?: string[];
  answer?: string;
  explanation?: string;
  tableRows?: string[][];
  diagramCaption?: string;
  speakerNotes?: string;
}

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function replacePlaceholders(text: string, values: Record<string, string>): string {
  let out = text;
  for (const [key, value] of Object.entries(values)) {
    out = out.split(key).join(value);
  }
  return out.replace(/\{\{[a-z0-9_]+\}\}/gi, '').trim();
}

function estimateTextOverflow(text: string, width: number, height: number, fontSize: number): boolean {
  if (!text) return false;
  const charsPerLine = Math.max(12, Math.floor(width / (fontSize * 0.56)));
  const paragraphs = text.split('\n');
  let totalLines = 0;
  for (const p of paragraphs) {
    totalLines += Math.max(1, Math.ceil(p.length / charsPerLine));
  }
  const lineHeightPx = fontSize * 1.5;
  return totalLines * lineHeightPx > height * 1.05;
}

function splitTextIntoChunks(text: string, maxChars: number): string[] {
  const lines = text.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length <= 1) {
    const words = text.split(/\s+/);
    const chunks: string[] = [];
    let current = '';
    for (const w of words) {
      if ((current + ' ' + w).trim().length > maxChars && current.length > 0) {
        chunks.push(current.trim());
        current = w;
      } else {
        current = (current + ' ' + w).trim();
      }
    }
    if (current) chunks.push(current.trim());
    return chunks.length ? chunks : [text];
  }

  const chunks: string[] = [];
  let current: string[] = [];
  let len = 0;
  for (const line of lines) {
    if (len + line.length > maxChars && current.length > 0) {
      chunks.push(current.join('\n'));
      current = [line];
      len = line.length;
    } else {
      current.push(line);
      len += line.length + 1;
    }
  }
  if (current.length) chunks.push(current.join('\n'));
  return chunks;
}

/**
 * Smart Layout Engine:
 * Preserves selected template theme, colors, fonts, shapes, and placeholder geometry.
 * Automatically binds AI-generated content to matching template layouts and splits
 * overflowing body content across continuation slides instead of shrinking font sizes excessively.
 */
export function buildSlidesFromSpecs(
  specs: StructuredSlideSpec[],
  template: SlideTemplate,
  meta: {
    subject?: string;
    className?: string;
    chapter?: string;
    instituteName?: string;
    teacherName?: string;
    footerText?: string;
  },
): CanonicalSlide[] {
  const resultSlides: CanonicalSlide[] = [];

  for (const spec of specs) {
    const bodyText =
      spec.body ||
      (spec.bullets && spec.bullets.length > 0
        ? spec.bullets.map((b) => `• ${b}`).join('\n')
        : spec.diagramCaption || '');

    const targetLayoutType: SlideLayoutType =
      spec.layoutType === 'objectives' ||
      spec.layoutType === 'introduction' ||
      spec.layoutType === 'summary' ||
      spec.layoutType === 'numerical' ||
      spec.layoutType === 'explanation' ||
      spec.layoutType === 'diagram'
        ? 'content'
        : spec.layoutType === 'two_column'
          ? 'comparison'
          : spec.layoutType;

    const matchedBlueprint =
      template.layouts.find((l) => l.layoutType === spec.layoutType) ||
      template.layouts.find((l) => l.layoutType === targetLayoutType) ||
      template.layouts.find((l) => l.layoutType === 'content') ||
      template.layouts[0];

    const bodyEl = matchedBlueprint.elements.find(
      (e) => e.placeholderKey === '{{body}}' || e.placeholderKey === '{{explanation}}',
    );

    const shouldSplitBody =
      bodyEl &&
      bodyText.length > 520 &&
      estimateTextOverflow(bodyText, bodyEl.width, bodyEl.height, bodyEl.fontSize || 20);

    const bodyChunks = shouldSplitBody ? splitTextIntoChunks(bodyText, 480) : [bodyText];

    bodyChunks.forEach((chunk, chunkIdx) => {
      const slideTitle =
        chunkIdx === 0 ? spec.title : `${spec.title} (Part ${chunkIdx + 1})`;

      const opts = spec.options || [];
      const inlineOptions = opts.length
        ? opts
            .slice(0, 4)
            .map((opt, idx) => `(${String.fromCharCode(65 + idx)}) ${opt}`)
            .join('    ')
        : '';

      const values: Record<string, string> = {
        '{{title}}': slideTitle,
        '{{subject}}': meta.subject || 'Science',
        '{{class}}': meta.className || 'Class 10',
        '{{chapter}}': spec.subtitle || meta.chapter || slideTitle,
        '{{body}}': chunk,
        '{{left_column}}': spec.leftColumn || chunk,
        '{{right_column}}': spec.rightColumn || '',
        '{{question}}': spec.question || spec.title,
        '{{option_a}}': opts[0] || '',
        '{{option_b}}': opts[1] || '',
        '{{option_c}}': opts[2] || '',
        '{{option_d}}': opts[3] || '',
        '{{options_inline}}': inlineOptions,
        '{{answer}}': spec.answer || '',
        '{{explanation}}': spec.explanation || '',
        '{{institute_name}}': meta.instituteName || 'VidyaDeck Coaching',
        '{{teacher_name}}': meta.teacherName || 'Teacher',
        '{{footer_text}}': meta.footerText || 'Best Concept · Easy Tricks · Top Result',
      };

      const elements: CanvasElement[] = matchedBlueprint.elements.map((el) => {
        const cloned: CanvasElement = {
          ...el,
          id: makeId('el'),
        };
        if (cloned.type === 'text' && cloned.text) {
          cloned.text = replacePlaceholders(cloned.text, values);
        }
        if (cloned.type === 'table' && spec.tableRows && spec.tableRows.length > 0) {
          cloned.tableRows = spec.tableRows;
        }
        return cloned;
      });

      resultSlides.push({
        id: makeId('slide'),
        layoutType: spec.layoutType,
        title: slideTitle,
        backgroundColor: matchedBlueprint.backgroundColor || template.theme.backgroundColor,
        ...(matchedBlueprint.backgroundGradient
          ? { backgroundGradient: matchedBlueprint.backgroundGradient }
          : {}),
        speakerNotes: spec.speakerNotes || '',
        elements,
      });
    });
  }

  return resultSlides;
}
