import {
  getCanvasDimensions,
  type AspectRatio,
  type CanonicalSlide,
  type QualityIssue,
  type QualityReport,
} from '../types/canonical.ts';

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  if (!a || !b) return 7;
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const light = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (light + 0.05) / (dark + 0.05);
}

export function analyzePresentationQuality(
  slides: CanonicalSlide[],
  aspectRatio: AspectRatio = '16:9',
): QualityReport {
  const { width, height } = getCanvasDimensions(aspectRatio);
  const issues: QualityIssue[] = [];

  slides.forEach((slide, slideIndex) => {
    const visibleTextEls = slide.elements.filter(
      (e) => e.type === 'text' && (e.text || '').trim().length > 0,
    );
    if (slide.elements.length === 0 || (visibleTextEls.length === 0 && !slide.elements.some((e) => e.type === 'image' || e.type === 'table'))) {
      issues.push({
        id: `empty-${slideIndex}`,
        slideIndex,
        severity: 'error',
        code: 'EMPTY_SLIDE',
        message: `Slide ${slideIndex + 1} has no visible text, table, or image content.`,
        autoFixable: false,
      });
    }

    slide.elements.forEach((el) => {
      // Off-canvas check
      if (el.x < 0 || el.y < 0 || el.x + el.width > width + 2 || el.y + el.height > height + 2) {
        issues.push({
          id: `offcanvas-${slideIndex}-${el.id}`,
          slideIndex,
          elementId: el.id,
          severity: 'warning',
          code: 'OFF_CANVAS',
          message: `Slide ${slideIndex + 1}: Element extends beyond the ${aspectRatio} canvas boundary.`,
          autoFixable: true,
        });
      }

      if (el.type === 'text') {
        const fontSize = el.fontSize || 18;
        if (fontSize < 13) {
          issues.push({
            id: `smallfont-${slideIndex}-${el.id}`,
            slideIndex,
            elementId: el.id,
            severity: 'warning',
            code: 'SMALL_FONT',
            message: `Slide ${slideIndex + 1}: Text size (${fontSize}px) may be difficult to read in classroom projection.`,
            autoFixable: true,
          });
        }

        // Contrast check against slide background
        if (el.color && slide.backgroundColor) {
          const ratio = contrastRatio(el.color, slide.backgroundColor);
          if (ratio < 3.2) {
            issues.push({
              id: `contrast-${slideIndex}-${el.id}`,
              slideIndex,
              elementId: el.id,
              severity: 'warning',
              code: 'LOW_CONTRAST',
              message: `Slide ${slideIndex + 1}: Low text contrast (${ratio.toFixed(1)}:1) against background.`,
              autoFixable: true,
            });
          }
        }

        // Estimated text overflow check
        const text = el.text || '';
        const charsPerLine = Math.max(10, Math.floor(el.width / (fontSize * 0.56)));
        const lines = text
          .split('\n')
          .reduce((acc, p) => acc + Math.max(1, Math.ceil(p.length / charsPerLine)), 0);
        const estimatedHeight = lines * fontSize * (el.lineHeight || 1.45);
        if (estimatedHeight > el.height * 1.15) {
          issues.push({
            id: `overflow-${slideIndex}-${el.id}`,
            slideIndex,
            elementId: el.id,
            severity: 'warning',
            code: 'TEXT_OVERFLOW',
            message: `Slide ${slideIndex + 1}: Text may clip vertically inside its container (${Math.round(estimatedHeight)}px vs ${Math.round(el.height)}px).`,
            autoFixable: true,
          });
        }

        // Check unreplaced placeholder tokens
        if (/\{\{[a-z0-9_]+\}\}/i.test(text)) {
          issues.push({
            id: `placeholder-${slideIndex}-${el.id}`,
            slideIndex,
            elementId: el.id,
            severity: 'error',
            code: 'UNBOUND_PLACEHOLDER',
            message: `Slide ${slideIndex + 1}: Contains unreplaced template placeholder text.`,
            autoFixable: false,
          });
        }

        // Devanagari / Math symbol advisory check
        if (/[\u0900-\u097F]/.test(text) && el.fontFamily && !el.fontFamily.includes('Noto')) {
          issues.push({
            id: `hindi-${slideIndex}-${el.id}`,
            slideIndex,
            elementId: el.id,
            severity: 'info',
            code: 'DEVANAGARI_FONT',
            message: `Slide ${slideIndex + 1}: Hindi Devanagari detected — Noto Sans Devanagari fallback will be applied during export.`,
            autoFixable: true,
          });
        }
      }

      if (el.type === 'image' && !el.imageUrl) {
        issues.push({
          id: `missingimg-${slideIndex}-${el.id}`,
          slideIndex,
          elementId: el.id,
          severity: 'error',
          code: 'MISSING_IMAGE',
          message: `Slide ${slideIndex + 1}: Image container has no image source attached.`,
          autoFixable: false,
        });
      }
    });

    // Overlap detection between text boxes
    const textBoxes = slide.elements.filter((e) => e.type === 'text');
    for (let i = 0; i < textBoxes.length; i++) {
      for (let j = i + 1; j < textBoxes.length; j++) {
        const a = textBoxes[i];
        const b = textBoxes[j];
        const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
        if (overlapX > 16 && overlapY > 16) {
          issues.push({
            id: `overlap-${slideIndex}-${a.id}-${b.id}`,
            slideIndex,
            elementId: b.id,
            severity: 'warning',
            code: 'ELEMENT_OVERLAP',
            message: `Slide ${slideIndex + 1}: Two text elements overlap vertically.`,
            autoFixable: true,
          });
        }
      }
    }
  });

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const score = Math.max(35, Math.min(100, 100 - errorCount * 14 - warningCount * 5));

  return {
    score,
    advisoryNote:
      'Quality score is advisory based on layout geometry, contrast, and typography checks. Always review slides before final printing or presenting.',
    issues,
    checkedAt: new Date().toISOString(),
  };
}

export function autoFixPresentationIssues(
  slides: CanonicalSlide[],
  aspectRatio: AspectRatio = '16:9',
): CanonicalSlide[] {
  const { width, height } = getCanvasDimensions(aspectRatio);

  return slides.map((slide) => {
    const fixedElements = slide.elements.map((el) => {
      const next = { ...el };
      // Clamp within canvas bounds
      next.x = Math.max(16, Math.min(next.x, width - Math.min(next.width, width - 32)));
      next.y = Math.max(16, Math.min(next.y, height - Math.min(next.height, height - 32)));
      next.width = Math.min(next.width, width - next.x - 16);
      next.height = Math.min(next.height, height - next.y - 16);

      if (next.type === 'text') {
        if ((next.fontSize || 18) < 14) {
          next.fontSize = 14;
        }
        // Expand box height gently if text overflows
        const fontSize = next.fontSize || 18;
        const text = next.text || '';
        const charsPerLine = Math.max(12, Math.floor(next.width / (fontSize * 0.56)));
        const lines = text
          .split('\n')
          .reduce((acc, p) => acc + Math.max(1, Math.ceil(p.length / charsPerLine)), 0);
        const neededH = Math.ceil(lines * fontSize * (next.lineHeight || 1.45) + 12);
        if (neededH > next.height) {
          const maxAvailableH = height - next.y - 20;
          if (neededH <= maxAvailableH) {
            next.height = neededH;
          } else {
            next.height = maxAvailableH;
            next.fontSize = Math.max(14, Math.floor(fontSize * 0.9));
          }
        }
        if (/[\u0900-\u097F]/.test(text)) {
          next.fontFamily = 'Noto Sans Devanagari';
        }
        if (next.color && slide.backgroundColor && contrastRatio(next.color, slide.backgroundColor) < 3.5) {
          const bgRgb = hexToRgb(slide.backgroundColor);
          const bgLum = bgRgb ? relativeLuminance(bgRgb) : 1;
          next.color = bgLum > 0.45 ? '#0F172A' : '#F8FAFC';
        }
      }
      return next;
    });

    return { ...slide, elements: fixedElements };
  });
}
