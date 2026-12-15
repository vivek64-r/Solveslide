# VidyaDeck Export Engine

All exports are generated directly from the canonical slide and question JSON models in `src/lib/exportEngine.ts`.

## 1. Editable PowerPoint Export (`.pptx`)
- Powered by **PptxGenJS** (`LAYOUT_WIDE`, 16:9 widescreen).
- Converts every canonical element (`text`, `bullets`, `shape`, `badge`, `table`, `image`, `divider`) into native editable PowerPoint objects—never flat raster screenshots.
- Preserves theme backgrounds, solid/rounded vector shapes, bold/italic typography, font sizes, bullet formatting, colors, alignment, and slide speaker notes.
- Compatible with Microsoft PowerPoint, Google Slides, and LibreOffice Impress.

## 2. Presentation PDF Export (`.pdf`)
- Powered by **jsPDF** (`landscape`, `1280 x 720` pt scale).
- Renders vector backgrounds, accent shapes, and selectable/searchable text boxes matching the editor canvas layout.
- Multi-line wrapping respects element bounds and margins cleanly.

## 3. Question Paper & Answer Key PDF Export (`.pdf`)
- Supports structured exam-ready formatting for Indian schools and coaching institutes:
  - Header block with institute/school name, subject, board/class, duration, and maximum marks.
  - General instructions section.
  - Numbered questions grouped by section/marks with cleanly aligned MCQ options (`(A)`, `(B)`, `(C)`, `(D)`), assertion-reason blocks, and space-efficient pagination.
  - Separate **Answer Key & Detailed Solutions** document or appended solution section so teachers can distribute papers without answers.

## Export History & Audit
- Completed downloads are logged to the user's `downloads` collection in Firestore and accessible anytime from `/downloads`.
