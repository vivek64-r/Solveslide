# Project Architecture

## Technology Stack & Rationale
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4 (with dual-theme `@custom-variant dark`), React Router v7, Recharts.
- **Backend**: Express (`server.ts`) running via `tsx` on port 3000, mounting Vite middleware in development and serving static production assets in production.
- **Database & Auth**: Firebase Firestore (Enterprise Edition) + Firebase Authentication, with `firebase-admin` ID token cryptographic verification on every protected Express API route. *(Selected for zero-latency managed hosting and strict row/document security rules via `firestore.rules` in this cloud runtime).*
- **AI Engine**: Server-side `@google/genai` SDK (`gemini-4-hydrogen` default, admin-configurable) with strict JSON schema output (`responseSchema`) and Zod request validation.
- **Document Extraction**: `multer` (memory storage, 15MB limit, MIME allowlist), `mammoth` (DOCX), UTF-8 decoding (TXT), and Gemini Multimodal Vision OCR (PDF, scanned PDF, JPG, PNG, WEBP) with explicit uncertain-segment flagging.
- **Export Engine**: Canonical slide JSON rendered consistently across browser preview (`SlideCanvasPreview.tsx`), editable PowerPoint (`pptxgenjs`), and selectable-text PDF (`jspdf`).
