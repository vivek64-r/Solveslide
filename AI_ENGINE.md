# VidyaDeck AI Engine

All AI generation runs strictly server-side in `src/server/aiEngine.ts` using the `@google/genai` SDK. API keys never reach browser bundles or client responses.

## Model Configuration
- **Default Model**: `gemini-4-hydrogen` (fast structured JSON output, bilingual Hindi/English/Hinglish support, multimodal OCR).
- **Lightweight Fallback / Admin-Selectable Model**: `gemini-3.5-flash-lite` (configurable from Admin Control Center -> Settings).
- Every request passes `httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }` and strict `responseMimeType: 'application/json'` with schema constraints where structured outputs are required.

## Pipelines
1. **Bilingual Intent & Chat Assistant (`/api/ai/chat`)**
   - Supports English, Hindi (Devanagari), and Hinglish prompts.
   - Identifies whether the user intends to build a question set, a slide deck, or both, and returns actionable presets to launch the respective generator directly.
2. **Question Generator (`/api/ai/generate-questions`)**
   - Supports 23 question types (MCQ single/multi, Fill-in-the-Blanks, True/False, Assertion-Reason, Match the Following, Case Study, Numerical, Very Short, Short, Long, Comprehension, etc.), Indian boards (CBSE, ICSE, NCERT, State Boards, JEE, NEET, CUET, UPSC), Bloom's taxonomy levels, and difficulty tiers.
   - Runs automated post-processing quality & deduplication checks (normalizing stems, validating options/answer keys, ensuring non-empty explanations).
3. **Presentation Generator (`/api/ai/generate-presentation`)**
   - Generates canonical slide payloads mapped to the selected template's layout slots (`title`, `agenda`, `content`, `two_column`, `quiz`, `comparison`, `summary`, etc.).
   - Enforces concise bullet budgets and clean Devanagari/English copy before handing off to the Smart Layout Engine (`src/lib/layoutEngine.ts`).
4. **Single-Slide AI Transform (`/api/ai/transform-slide`)**
   - Supports inline actions inside the Online Editor: simplify language, expand with examples, translate (English <-> Hindi <-> Hinglish), convert to quiz slide, or tighten bullets while preserving the slide's template geometry.
5. **Multimodal Document OCR (`/api/documents/extract`)**
   - Accepts PDF, DOCX, TXT, PNG, JPG, and WEBP uploads (max 15 MB).
   - Extracts DOCX via `mammoth`, plain text directly, and runs Gemini multimodal OCR for scanned PDFs and textbook/handwritten photos.

## Safeguards & Telemetry
- Authenticated Firebase ID token required on every `/api/ai/*` and `/api/documents/*` route.
- Per-user sliding-window rate limiter, active concurrency lock, and idempotency key deduplication prevent duplicate credit charges on retries.
- Token counts, model IDs, latencies, and failed jobs are logged in server telemetry and viewable under `/admin/ai-usage` and `/admin/failed-jobs`.
