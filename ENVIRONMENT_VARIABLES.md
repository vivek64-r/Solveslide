# VidyaDeck Environment Variables

Never commit real secrets to source control. Use `.env.example` as the template and inject secrets through your deployment platform's Secrets manager.

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Server only | **Yes** | Gemini API key used by `src/server/aiEngine.ts` for AI Chat, Question Generator, Presentation Generator, Slide Transforms, and OCR. |
| `APP_URL` | Server only | Recommended | Public base URL of the hosted application for webhook callbacks and email links. |
| `PORT` | Server only | Optional | HTTP listen port (defaults to `3000`). |
| `RAZORPAY_KEY_ID` | Server only | Optional | Razorpay public key ID for INR subscription & credit pack checkout. |
| `RAZORPAY_KEY_SECRET` | Server only | Optional | Razorpay API secret for order creation and payment verification. |
| `RAZORPAY_WEBHOOK_SECRET` | Server only | Optional | Razorpay webhook HMAC-SHA256 signing secret. |
| `STRIPE_SECRET_KEY` | Server only | Optional | Stripe secret key for international card checkout. |
| `STRIPE_WEBHOOK_SECRET` | Server only | Optional | Stripe webhook signature secret. |
| `RESEND_API_KEY` | Server only | Optional | Resend API key for transactional invoices, receipts, and support notifications. |
| `SUPPORT_FROM_EMAIL` | Server only | Optional | Verified sender address for transactional email (e.g. `support@vidyadeck.in`). |

## Client-Side Variables
- VidyaDeck does **not** require any `VITE_*` secret keys.
- Firebase client configuration is loaded from `firebase-applet-config.json`.
