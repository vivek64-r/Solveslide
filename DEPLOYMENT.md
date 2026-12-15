# VidyaDeck Deployment Guide

## Architecture Summary
- Single-port Node.js + Express server (`server.ts`) running on port `3000`.
- In development (`npm run dev`), Express mounts Vite middleware for fast SPA serving alongside `/api/*`.
- In production (`npm run build && npm start`), Express serves the compiled `dist/` static bundle with SPA fallback routing for all React Router paths and handles all `/api/*` endpoints.

## Build & Run Commands
```bash
npm install
npm run build
npm start
```

## Firebase Configuration
- `firebase-applet-config.json` contains the provisioned Firebase web configuration and named Firestore database ID (`ai-studio-f33d7605-690a-4700-ab94-ada2e331fc3d`).
- Security rules live in `firestore.rules` and are deployed directly to the project.
- **Optional Firebase Console Step**: Google Sign-In is ready immediately. If you also want Email/Password login active in production, enable the **Email/Password** provider inside Firebase Console -> Authentication -> Sign-in method.

## Environment Configuration
Set server-side environment variables in your hosting environment (Cloud Run / AI Studio Secrets / Node host) per `ENVIRONMENT_VARIABLES.md`:
- Required for AI generation: `GEMINI_API_KEY`
- Optional for live payments: Razorpay or Stripe keys
- Optional for transactional email: `RESEND_API_KEY`
