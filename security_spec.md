# LHSE Smart Document AI V2.0 — Security Specification

## 1. Data Invariants
1. **Identity Integrity**: Every user profile (`/users/{userId}`), directory entry (`/userDirectory/{userId}`), and newly created document (`/documents/{documentId}`) binds `uid` / `ownerId` to `request.auth.uid`, requiring `request.auth.token.email_verified == true`.
2. **Privilege Escalation Prevention**: Users cannot assign themselves `'reviewer'`, `'executive'`, or `'admin'` roles during registration or profile updates. Only verified admins (including bootstrapped admin `nokohn@gmail.com`) may modify RBAC roles.
3. **13-State Workflow & Version Lock**: Documents start in `'draft'` with empty `signatureHash` and `registryCode`. Status transitions follow `WORKFLOW_TRANSITIONS` (`draft -> submitted -> pending_review -> pending_approval -> approved -> pending_signature -> signed -> registered -> issued -> archived`, plus `returned_for_revision`, `rejected`, `revoked`). Once `signed`, `registered`, `issued`, `archived`, or `revoked`, `title`, `contentHtml`, `docType`, and `recipient` are strictly immutable.
4. **Server-Authoritative Integrity Proofs**: `POST /api/documents/sign-hash` loads the document and user role from trusted Firestore, verifies assigned authority, workflow state, optimistic version, and explicit executive consent, and computes an **HMAC-SHA256 Integrity Proof** from stored DB content (never trusting client payload). Production startup fails closed unless `DOCUMENT_SIGNING_SECRET` (>=32 chars) is configured.
5. **Confidentiality Enforcement**: Confidential documents (`priority == 'confidential'`) are restricted to owner, assigned reviewer, assigned approver, executives, and admins; invoking Gemini AI on confidential documents requires explicit user & organizational authorization.
6. **Public Verification Isolation (`/verificationTokens/{token}`)**: Exact-token `get` is permitted for public QR verification; `list` enumeration is denied. Token records store zero confidential body/title/recipient fields.
7. **Audit & Revision Immutability**: `/documents/{documentId}/auditLogs` and `/documents/{documentId}/revisions` are append-only; updates and deletes are unconditionally denied.
8. **Monotonic Atomic Sequences (`/sequences/{sequenceId}`)**: Registry numbers increment strictly by `+1` and cannot be decremented or deleted.

## 2. Adversarial Security Test Matrix (Expanded V2.0)
1. **DD-01**: Unverified email user attempts document creation -> `PERMISSION_DENIED`.
2. **DD-02**: Non-admin user self-assigns admin role in `/users/{uid}` -> `PERMISSION_DENIED`.
3. **DD-03**: User spoofs `ownerId` on document create -> `PERMISSION_DENIED`.
4. **DD-04**: Shadow ghost field injected into document write -> `PERMISSION_DENIED`.
5. **DD-05**: Document created directly in `approved` or `signed` state -> `PERMISSION_DENIED`.
6. **DD-06**: Staff user attempts executive approval or signing transition -> `PERMISSION_DENIED`.
7. **DD-07**: Owner edits `contentHtml` on `signed` / `issued` / `archived` document -> `PERMISSION_DENIED`.
8. **DD-08**: Actor attempts to delete immutable audit log or revision snapshot -> `PERMISSION_DENIED`.
9. **DD-09**: Orphaned audit log created under missing document -> `PERMISSION_DENIED`.
10. **DD-10**: Standard staff attempts blanket `list` of `/users` PII or `/verificationTokens` -> `PERMISSION_DENIED`.
11. **DD-11**: Malicious invalid document ID path poisoning -> `PERMISSION_DENIED`.
12. **DD-12**: Backdated client `createdAt` timestamp forgery -> `PERMISSION_DENIED`.
13. **DD-13**: Unassigned staff reads `confidential` document -> `PERMISSION_DENIED`.
14. **DD-14**: Sequence counter decremented or deleted -> `PERMISSION_DENIED`.
