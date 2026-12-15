# Database Schema & Security Model

All entities are modeled in `firebase-blueprint.json` and enforced on the server via deployed `firestore.rules` (audited with `@firebase/eslint-plugin-security-rules`).

## Collections (17 Total)
1. `/users/{userId}` — Private PII profile, role (`user | premium | institute | admin | super_admin`), `planId`, `credits`, `status`. Strictly owner-or-admin readable; users cannot self-promote roles or inflate credits.
2. `/admins/{adminId}` — Authoritative admin lookup records.
3. `/presentations/{presentationId}` — Owner-scoped canonical JSON slide decks.
4. `/questionSets/{setId}` — Owner-scoped generated question sets and formatted exam papers.
5. `/questionBank/{questionId}` — Searchable, taggable individual questions with provenance (`ai_generated | user_provided | verified_pyq | from_upload | adapted`).
6. `/templates/{templateId}` — Public catalog + user custom multi-layout templates.
7. `/conversations/{conversationId}` — Bilingual AI chat history & detected intent slots.
8. `/uploadedDocs/{docId}` — Extracted document text and OCR uncertainty metadata.
9. `/downloads/{downloadId}` — Immutable export history log.
10. `/creditTransactions/{txId}` — Immutable credit deduction/adjustment ledger.
11. `/supportTickets/{ticketId}` — User support tickets with terminal-state locking once resolved.
12. `/notifications/{notificationId}` — User-specific in-app notifications.
13. `/announcements/{announcementId}` — Public active dashboard announcements (admin write).
14. `/coupons/{couponId}` — Admin-managed discount codes.
15. `/systemSettings/{settingId}` — Configurable AI model, credit costs, plans, ad controls, and maintenance flags.
16. `/auditLogs/{logId}` — Append-only admin action audit trail.
17. `/contactMessages/{messageId}` — Public contact inquiries (admin read-only).
