# VidyaDeck Canonical Slide & Template Format

VidyaDeck uses a single canonical JSON schema (`src/types/canonical.ts`) shared across AI generation, the Custom Template Studio, the Online Presentation Editor, the Quality Checker, and both PPTX/PDF exporters.

## Coordinate System
- Logical 16:9 canvas: **1280 x 720** units (`SLIDE_WIDTH = 1280`, `SLIDE_HEIGHT = 720`).
- Every element defines normalized box geometry (`x`, `y`, `width`, `height`), `rotation`, `zIndex`, `opacity`, and lock/visibility flags.
- Exporters map `1280 x 720` proportionally to native 16:9 widescreen inches (`13.333" x 7.5"`) in PowerPoint (`pptxgenjs`) and exact 16:9 points in `jspdf`.

## Template Structure (`PresentationTemplate`)
```json
{
  "id": "cbse-science-clean",
  "name": "CBSE Science Studio",
  "category": "education",
  "theme": {
    "backgroundColor": "#FFFFFF",
    "surfaceColor": "#F8FAFC",
    "primaryColor": "#1D4ED8",
    "accentColor": "#0EA5E9",
    "textColor": "#0F172A",
    "mutedTextColor": "#475569",
    "headingFont": "Bricolage Grotesque",
    "bodyFont": "Plus Jakarta Sans"
  },
  "layouts": [
    {
      "id": "content",
      "name": "Concept + Bullets",
      "kind": "content",
      "elements": [
        { "id": "el-title", "type": "text", "placeholderKey": "{{slide_title}}", "x": 64, "y": 52, "width": 1152, "height": 74 },
        { "id": "el-body", "type": "bullets", "placeholderKey": "{{bullet_points}}", "x": 64, "y": 156, "width": 1152, "height": 480 }
      ]
    }
  ]
}
```

## Supported Placeholder Tokens
Custom templates built in `/template-studio` bind dynamic AI content via double-brace tokens:
- `{{deck_title}}`, `{{deck_subtitle}}`, `{{subject}}`, `{{grade_level}}`, `{{author}}`
- `{{slide_title}}`, `{{slide_subtitle}}`, `{{body_text}}`, `{{bullet_points}}`
- `{{left_column}}`, `{{right_column}}`, `{{key_takeaway}}`
- `{{question_text}}`, `{{options_list}}`, `{{answer_key}}`, `{{explanation}}`
- `{{footer_text}}`, `{{slide_number}}`

## Smart Layout Engine (`src/lib/layoutEngine.ts`)
- Preserves template typography, background shapes, accent bars, and placeholder positions.
- Estimates line counts for Latin and Devanagari scripts and automatically splits overflowing bullet lists across continuation slides (`(Cont.)`) instead of clipping text.
- The Quality Checker (`src/lib/qualityChecker.ts`) validates WCAG contrast, bounding-box overflow, element overlaps, and minimum font sizes, with a one-click auto-fix pass.
