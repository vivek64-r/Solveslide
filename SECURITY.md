# VidyaDeck Security Architecture

## Authentication & Session Verification
- **Client Auth**: Firebase Authentication (Google Sign-In and Email/Password).
- **Server Verification**: `src/server/auth.ts` verifies every `Authorization: Bearer <idToken>` header using `firebase-admin/auth` (`verifyIdToken`) bound to the project's Firebase Project ID.
- **Role-Based Access Control (RBAC)**:
  - Admin routes (`/api/admin/*`) require both a verified Firebase ID token and admin role enforcement (`requireAdmin`).
  - Frontend admin routes (`/admin/*`) are additionally gated by `RequireAdmin` in `src/App.tsx`.

## Firestore Security Rules (`firestore.rules`)
- Default-deny catch-all rule (`match /{document=**} { allow read, write: if false; }`).
- Every user-owned document (`presentations`, `question_sets`, `question_bank`, `templates`, `downloads`, `notifications`, `support_tickets`, `credit_ledger`) enforces strict `uid == request.auth.uid` ownership checks on read and write.
- Users cannot self-elevate their `role` or tamper with protected plan/admin fields.
- System collections (`platform_settings`, `coupons`, `announcements`, `audit_logs`, `failed_jobs`) restrict writes to verified admin accounts.
- Validated with `@firebase/eslint-plugin-security-rules` (`npx eslint firestore.rules` — 0 errors) and deployed to the provisioned Firestore database.

## API & Input Hardening
- All AI, document extraction, and billing endpoints validate request payloads with **Zod** schemas before processing.
- File uploads use `multer` memory storage with strict 15 MB size limit and MIME/extension allowlist (`.pdf`, `.docx`, `.txt`, `.png`, `.jpg`, `.jpeg`, `.webp`).
- Per-user sliding-window rate limiting, concurrency locking, and idempotency checks protect `/api/ai/*` endpoints against abuse and duplicate retries.
- Payment webhooks verify cryptographic HMAC-SHA256 signatures using `crypto.timingSafeEqual` when gateway secrets are configured.
- No `dangerouslySetInnerHTML`, no hardcoded secrets, and no client-side exposure of `GEMINI_API_KEY` or gateway secrets.
