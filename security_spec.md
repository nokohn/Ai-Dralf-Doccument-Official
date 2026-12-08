# LHSE Smart Document AI V3.0 — Security Specification

## 1. Data Invariants
1. **Identity Integrity & Zero Hardcoded Personal Emails**: Every user profile (`/users/{userId}`), directory entry (`/userDirectory/{userId}`), and newly created document (`/documents/{documentId}`) binds `uid` / `ownerId` to `request.auth.uid`, requiring `request.auth.token.email_verified == true`. No personal email literals exist in source code or Firestore rules; initial admin bootstrap uses server-side `BOOTSTRAP_ADMIN_EMAILS`, `/admins/{uid}`, or verified existing admin profiles.
2. **Privilege Escalation Prevention & Suspended Account Guard**: Client self-registration enforces `role == 'staff'`. Suspended users (`active == false`) are denied access across API and rules. Only verified admins may modify RBAC roles via `/api/admin/users/:uid/role`.
3. **Server-Authoritative 13-State Workflow & Version Lock**: Workflow transitions run through `POST /api/documents/:id/transition`, `POST /api/documents/sign-hash`, `POST /api/documents/register`, and `POST /api/documents/revoke` backed by `server/workflowEngine.ts`. `workflowConfigs/default` policies (`requireReviewerBeforeExecutive`, `allowSelfReview`, `requireExecutiveConsentForProof`) and strict `version == existing().version + 1` concurrency checks are enforced. Once `signed`, `registered`, `issued`, `archived`, or `revoked`, `title`, `contentHtml`, `docType`, and `recipient` are strictly immutable.
4. **Canonical Immutable Snapshots & Key-Rotated HMAC-SHA256 Proofs**:
   - `POST /api/documents/sign-hash` creates an append-only `signedSnapshots/{snapshotId}` document and binds `signingKeyId` + canonical JSON SHA-256 `contentDigest` + HMAC-SHA256 proof.
   - `POST /api/documents/register` formats sequential registry numbers using `orgSettings.docNumberFormat`, increments `sequences/{seqId}` atomically, and creates an append-only `issuedSnapshots/{snapshotId}` document.
   - Key rotation is supported via `DOCUMENT_SIGNING_KEYS` and `DOCUMENT_SIGNING_ACTIVE_KEY_ID` (fallback `DOCUMENT_SIGNING_SECRET`, min 32 chars in production).
   - **Legal Distinction**: HMAC-SHA256 integrity proofs are internal tamper-evidence proofs and are explicitly distinct from qualified X.509 PKI digital signatures.
5. **Confidentiality Enforcement**: Confidential documents (`priority == 'confidential'`) and their snapshots are restricted to owner, assigned reviewer, assigned approver, executives, and admins. AI endpoints verify DB document priority + `orgSettings/default.allowConfidentialAi` + per-document approval server-side.
6. **Hardened Public QR Verification (`/api/verify/:token`)**: Rate-limited public endpoint verifies bound HMAC proof in constant time (`crypto.timingSafeEqual`) using `signingKeyId` and classifies tokens into `'valid' | 'revoked' | 'superseded' | 'not_officially_issued' | 'integrity_check_failed' | 'not_found'` without leaking confidential body/title/recipient/PII.
7. **Append-Only Collections**: `auditLogs`, `revisions`, `signedSnapshots`, `issuedSnapshots`, `idempotencyKeys`, and `adminAuditLogs` unconditionally deny `update` and `delete`.

## 2. Adversarial Security Test Matrix (V3.0)
1. **DD-01**: Unverified email user attempts document creation -> `PERMISSION_DENIED`.
2. **DD-02**: Non-admin user self-assigns admin role in `/users/{uid}` -> `PERMISSION_DENIED`.
3. **DD-03**: User spoofs `ownerId` on document create -> `PERMISSION_DENIED`.
4. **DD-04**: Shadow ghost field injected into document write -> `PERMISSION_DENIED`.
5. **DD-05**: Document created directly in `approved` or `signed` state -> `PERMISSION_DENIED`.
6. **DD-06**: Staff user attempts executive approval or signing transition -> `PERMISSION_DENIED`.
7. **DD-07**: Owner edits `contentHtml` on `signed` / `issued` / `archived` document -> `PERMISSION_DENIED`.
8. **DD-08**: Actor attempts to delete immutable audit log, revision, signedSnapshot, or issuedSnapshot -> `PERMISSION_DENIED`.
9. **DD-09**: Orphaned audit log created under missing document -> `PERMISSION_DENIED`.
10. **DD-10**: Standard staff attempts blanket `list` of `/users` PII or `/verificationTokens` -> `PERMISSION_DENIED`.
11. **DD-11**: Malicious invalid document ID path poisoning -> `PERMISSION_DENIED`.
12. **DD-12**: Backdated client `createdAt` timestamp forgery -> `PERMISSION_DENIED`.
13. **DD-13**: Unassigned staff reads `confidential` document or confidential snapshot -> `PERMISSION_DENIED`.
14. **DD-14**: Sequence counter decremented or deleted -> `PERMISSION_DENIED`.
15. **DD-15**: Suspended user (`active == false`) attempts workflow mutation -> `PERMISSION_DENIED`.
16. **DD-16**: Replayed or mismatched optimistic version update (`version != existing + 1`) -> `PERMISSION_DENIED`.
