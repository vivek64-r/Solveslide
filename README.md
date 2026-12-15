# VidyaDeck — AI Presentation & Question Generator SaaS Platform

> "Tell AI what you want, select your template, generate professional content, edit it online, and download it."

## Overview
VidyaDeck is a full-stack AI authoring SaaS built for Indian students, teachers, coaching institutes, schools, colleges, and business teams. It combines bilingual Hindi/English/Hinglish AI generation, PDF/DOCX/Image OCR, a canonical JSON slide model, a Custom Template Studio, an online drag-and-drop presentation editor, native editable PPTX & selectable PDF exports, a searchable Question Bank, credit ledger, and an Admin Control Center.

## Quick Start
1. Install dependencies: `npm install`
2. Configure environment variables from `.env.example` (never expose server secrets to the browser).
3. Start development server: `npm run dev` (Express + Vite middleware on port 3000).
4. Build production bundle: `npm run build` and run `npm start`.

## Documentation Index
- `PROJECT_ARCHITECTURE.md` — Full-stack module layout and technology decisions
- `DATABASE_SCHEMA.md` — Firestore collections, entity schemas, and RBAC rules
- `API_DOCUMENTATION.md` — Authenticated Express `/api/*` endpoint specification
- `AI_ENGINE.md` — Modular Gemini AI engines, prompt safety, and validation
- `TEMPLATE_FORMAT.md` — Canonical JSON slide & placeholder template format
- `EXPORT_ENGINE.md` — Editable PPTX (`pptxgenjs`) and selectable PDF (`jspdf`) parity
- `SECURITY.md` — Zero-trust Firestore security rules, token verification, and privacy
- `DEPLOYMENT.md` — Production hosting, environment setup, and Firebase rules deploy
- `ENVIRONMENT_VARIABLES.md` — Required and optional server environment variables
- `TESTING.md` — Security, build, export, and responsive testing checklist
- `DEVELOPMENT_STATUS.md` — Honest status of completed vs credential-gated integrations
