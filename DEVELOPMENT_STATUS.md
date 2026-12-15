# VidyaDeck Development Status

## Completed & Live
- **Public SaaS Website**: All 13 public routes (`/`, `/features`, `/templates`, `/pricing`, `/about`, `/contact`, `/faq`, `/privacy`, `/terms`, `/refund-policy`, `/login`, `/signup`, `/forgot-password`) with light/dark theme toggle and responsive mobile/tablet/desktop layouts.
- **Authentication & Database**: Provisioned Firebase Authentication and Firestore database (`ai-studio-f33d7605-690a-4700-ab94-ada2e331fc3d`) with ESLint-verified, deployed `firestore.rules` and strict RBAC.
- **Server-Side Gemini AI Engine**: Authenticated `/api/ai/*` routes for bilingual AI Chat, 23-type Indian/business Question Generator with deduplication, Presentation Generator, Single-Slide Transform, and Multimodal OCR.
- **Document Extraction**: Upload and extract text from `.pdf`, `.docx`, `.txt`, and images (`.png`, `.jpg`, `.webp`) up to 15 MB.
- **Custom Template Studio & 12 Built-In Templates**: Visual drag-and-drop template builder with `{{placeholder}}` slot mapping plus 12 education and business multi-layout templates.
- **Online Presentation Editor & Quality Checker**: Live canvas editing, drag/resize, undo/redo, speaker notes, slide AI transform, WCAG contrast/overflow/overlap Quality Checker with Auto-Fix, and autosave.
- **Native Exports**: Editable `.pptx` (`pptxgenjs`), selectable `.pdf` (`jspdf`), and exam-ready Question Paper + separate Answer Key `.pdf`.
- **User Workspace**: All 17 authenticated routes (`/dashboard`, `/create`, `/ai-chat`, `/question-generator`, `/presentation-generator`, `/my-presentations`, `/my-questions`, `/question-bank`, `/my-templates`, `/template-studio`, `/editor/:id`, `/downloads`, `/billing`, `/credits`, `/profile`, `/settings`, `/help`).
- **Admin Control Center**: All 16 admin routes (`/admin` through `/admin/audit-logs`) with audited mutations, user management, coupon/announcement publishing, AI model configuration, and usage/failed-job telemetry.

## External Credentials Required for Optional Live Integrations
- **Live Payments (Razorpay / Stripe)**: Server checkout creation and HMAC-verified webhook endpoints are implemented in `server.ts`, and honestly report `503` (not configured) until `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET` + `RAZORPAY_WEBHOOK_SECRET` (or `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET`) are added to server secrets. No fake checkout success is ever simulated.
- **Transactional Emails (Resend)**: Add `RESEND_API_KEY` and `SUPPORT_FROM_EMAIL` to send live billing/support emails.
- **Email/Password Sign-In**: Google Sign-In works immediately; enable the **Email/Password** sign-in method in Firebase Console if you want password-based registration alongside Google Sign-In.

## Known Platform Notes
- Backend API routes verify Firebase ID tokens cryptographically via `firebase-admin/auth`; persistent records are stored in Firestore via authenticated client SDK calls guarded by deployed `firestore.rules`.
- Real-time AI usage and failed-job counters are tracked in server memory for the running instance alongside persistent Firestore audit logs.
