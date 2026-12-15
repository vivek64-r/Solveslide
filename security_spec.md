# VidyaDeck Security Specification (Payload-First Security TDD)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every user-owned document (`presentations`, `questionSets`, `questionBank`, `conversations`, `uploadedDocs`, `downloads`, `creditTransactions`, `supportTickets`, `notifications`) MUST have `ownerId == request.auth.uid` on create and remain immutable on update.
2. **No Self-Privilege Escalation**: Users creating `/users/{userId}` MUST only set `role == 'user'`, `planId == 'free'`, `status == 'active'`, and initial `credits <= 50`. Users can NEVER modify `role`, `planId`, or `status`, and can NEVER increase `credits` via client SDK.
3. **PII Isolation**: `/users/{userId}` contains private email and profile info; `get` is strictly restricted to `request.auth.uid == userId || isAdmin()`, and `list` is restricted to `isAdmin()`.
4. **Admin Verification**: `isAdmin()` requires `request.auth.token.email_verified == true` and either the bootstrapped Super Admin email (`vivek64250@gmail.com`) or existence in `/admins/{request.auth.uid}`.
5. **Terminal State Locking**: Resolved support tickets (`status == 'resolved'`) cannot be modified by non-admin users.
6. **Temporal Integrity**: All `createdAt` on create and `updatedAt` on update MUST equal `request.time` (enforced via `serverTimestamp()`).
7. **Strict Schema & Bounds**: Every string field enforces `.size() <= MAX`, arrays enforce `.size() <= MAX`, and document IDs enforce `^[a-zA-Z0-9_\-]+$` (<= 128 chars).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Admin Registration**: `POST /users/{uid}` with `{ role: "super_admin", planId: "institute", credits: 99999 }`
2. **Credit Inflation Update**: `PATCH /users/{uid}` increasing `credits` from `40` to `5000`
3. **Shadow Field Injection**: `PATCH /presentations/{id}` adding ghost field `{ isVerified: true }`
4. **Cross-User Presentation Read**: User B calling `GET /presentations/{userADocId}`
5. **Owner Hijacking**: User A updating `ownerId` on `/questionSets/{id}` to User B's UID
6. **Unverified Admin Email Spoof**: Request with `email: "vivek64250@gmail.com"` and `email_verified: false`
7. **PII Scraping List Query**: Non-admin user calling `LIST /users`
8. **ID Poisoning**: Creating `/presentations/../../malicious$$$...` (>128 chars or invalid chars)
9. **Denial-of-Wallet String Bomb**: Creating `/questionBank/{id}` with a 50KB `questionText`
10. **Forged Timestamp**: Creating `/presentations/{id}` with client-supplied `createdAt: "2020-01-01"` instead of `request.time`
11. **Terminal State Mutation**: Non-admin updating a `supportTickets/{id}` whose `status == 'resolved'`
12. **Unauthorized System Settings Tampering**: Non-admin writing to `/systemSettings/platform` or `/auditLogs/{id}`
