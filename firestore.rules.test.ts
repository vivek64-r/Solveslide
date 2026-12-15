/**
 * Security Rules Verification Suite for VidyaDeck Firestore Rules
 * Verifies the "Dirty Dozen" adversarial payloads defined in security_spec.md
 * against the rule logic invariants.
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOW';
  rationale: string;
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Self-Admin Registration Blocked',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Non-admin create enforces role == "user", planId == "free", credits == 50.',
  },
  {
    id: 'DD-02',
    name: 'Client Credit Inflation Blocked',
    collection: 'users',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'User credit update enforces incoming().credits <= existing().credits.',
  },
  {
    id: 'DD-03',
    name: 'Shadow Field Injection Blocked',
    collection: 'presentations',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidPresentation enforces strict keys().hasOnly() and affectedKeys().hasOnly().',
  },
  {
    id: 'DD-04',
    name: 'Cross-User Presentation Read Blocked',
    collection: 'presentations',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'allow get requires existing().ownerId == request.auth.uid || isAdmin().',
  },
  {
    id: 'DD-05',
    name: 'Owner Hijacking Blocked',
    collection: 'questionSets',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().ownerId == existing().ownerId enforces immutability.',
  },
  {
    id: 'DD-06',
    name: 'Unverified Admin Email Spoofing Blocked',
    collection: 'systemSettings',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'isAdmin() strictly requires request.auth.token.email_verified == true.',
  },
  {
    id: 'DD-07',
    name: 'PII User List Scraping Blocked',
    collection: 'users',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'allow list on /users is restricted exclusively to isAdmin().',
  },
  {
    id: 'DD-08',
    name: 'Document ID Poisoning Blocked',
    collection: 'presentations',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId() enforces ^[a-zA-Z0-9_\\-]+$ with size <= 128.',
  },
  {
    id: 'DD-09',
    name: 'Oversized String Resource Exhaustion Blocked',
    collection: 'questionBank',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidBoundedString(data.questionText, 1, 4000) rejects oversized strings.',
  },
  {
    id: 'DD-10',
    name: 'Forged Client Timestamp Blocked',
    collection: 'presentations',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().createdAt == request.time rejects arbitrary timestamps.',
  },
  {
    id: 'DD-11',
    name: 'Resolved Ticket Mutation Blocked',
    collection: 'supportTickets',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'existing().status != "resolved" locks terminal ticket states for non-admins.',
  },
  {
    id: 'DD-12',
    name: 'Non-Admin Audit Log Tampering Blocked',
    collection: 'auditLogs',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Audit logs allow create only for isAdmin() and forbid all updates/deletes.',
  },
];
