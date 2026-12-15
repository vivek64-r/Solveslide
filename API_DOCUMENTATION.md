# API Documentation

All private endpoints require `Authorization: Bearer <Firebase ID Token>` verified server-side by `firebase-admin/auth`.

- `GET /api/health` — Public health and gateway configuration check (never returns secrets).
- `POST /api/ai/chat` (Auth) — Bilingual Hindi/English/Hinglish intent extraction and conversational follow-ups.
- `POST /api/ai/generate-questions` (Auth) — Generates validated objective/subjective questions across Mode 1 (AI), Mode 2 (Upload), and Mode 3 (Combined), with idempotency key and concurrency protection.
- `POST /api/ai/generate-presentation` (Auth) — Generates structured slide specs for the Smart Layout Engine.
- `POST /api/ai/regenerate-slide` (Auth) — Transforms a single slide (rewrite, simplify, expand, translate Hindi/English, speaker notes) without regenerating the full deck.
- `POST /api/documents/extract` (Auth, `multipart/form-data`) — Extracts text from PDF, DOCX, TXT, JPG, PNG, WEBP (<=15MB) with OCR uncertainty flags.
- `POST /api/billing/create-checkout` (Auth) — Validates live payment gateway credentials (`RAZORPAY_KEY_ID` / `STRIPE_SECRET_KEY`); returns 503 if unconfigured.
- `POST /api/billing/webhook/razorpay` — HMAC-SHA256 webhook signature verifier.
- `GET /api/admin/telemetry` (Admin) — Live AI token usage, failed jobs, and gateway status.
- `POST /api/admin/ai-model` (Admin) — Switches active server AI model.
