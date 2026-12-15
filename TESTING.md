# VidyaDeck Testing & Verification Checklist

## Automated Verification
1. **TypeScript & Static Lint**: `npm run lint` (`tsc --noEmit`) verifies strict TypeScript soundness across client, server, and shared canonical types.
2. **Production Bundle**: `npm run build` compiles the Vite frontend bundle and copies generated visual assets into `dist/src/assets`.
3. **Firestore Security Rules Lint**: `npx eslint firestore.rules` validates security rules against `@firebase/eslint-plugin-security-rules`.
4. **Rules Unit Spec**: `firestore.rules.test.ts` documents and exercises user ownership isolation, admin-only mutations, and unauthenticated denial scenarios.

## Manual QA Matrix
- **Public Website**: Verify `/` landing page sections, `/features`, `/templates`, `/pricing`, `/about`, `/contact`, `/faq`, `/privacy`, `/terms`, `/refund-policy`, light/dark theme switching, and mobile/tablet/desktop responsiveness.
- **Authentication**: Verify Google Sign-In, Email/Password sign-up/sign-in, password reset flow, and protected route redirects (`/dashboard`, `/editor/:id`, `/admin`).
- **AI Workflows**:
  - Generate bilingual (English, Hindi, Hinglish) questions from topic or uploaded PDF/DOCX/image.
  - Save questions to `/question-bank`, filter/search, and export Question Paper PDF + Answer Key PDF.
  - Generate multi-slide presentations using built-in or custom templates.
- **Online Presentation Editor & Template Studio**:
  - Drag/resize elements, edit text/fonts/colors/alignment, reorder/duplicate/add/delete slides, undo/redo (`Ctrl+Z` / `Ctrl+Y`), run Quality Checker + Auto-Fix, autosave, and export editable `.pptx` and `.pdf`.
  - Create custom templates with `{{placeholder}}` fields in `/template-studio` and use them in `/presentation-generator`.
- **Admin Control Center**: Verify all 16 `/admin/*` views load cleanly for admin accounts and block standard users.
