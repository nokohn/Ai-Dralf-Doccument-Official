# LHSE Smart Document AI V3.0 — Security & Integrity Architecture

## 1. Threat Model & Trust Boundaries

| Boundary | Trusted Authority | Controls Enforced |
|---|---|---|
| Browser Client (`React SPA`) | Untrusted UI layer | Sanitizes rendered HTML with DOMPurify; submits authenticated requests with Firebase ID tokens (`Authorization: Bearer <token>`); cannot forge roles, hashes, sequence counters, or official workflow states. |
| Express API (`server.ts`, `server/workflowEngine.ts`) | Server-authoritative policy engine | Verifies Firebase RS256 JWT signatures against Google public X.509 certs (`email_verified == true`); enforces `workflowConfigs`, RBAC, optimistic concurrency (`expectedVersion`), idempotency keys, HMAC integrity signing, sequential numbering, and AI confidentiality policy. |
| Firestore Rules (`firestore.rules` / `DRAFT_firestore.rules`) | Database enforcement layer | Enforces schema validation, field-level diff locks, immutable `auditLogs`, `revisions`, `signedSnapshots`, `issuedSnapshots`, `idempotencyKeys`, and confidential read isolation. |
| Public QR Verification (`/api/verify/:token` & `/verify/:token`) | Rate-limited public endpoint | Exposes strictly whitelisted verification metadata (`docNumber`, `issuingOrg`, `department`, `docType`, `issueDate`, `verificationStatus`). Never returns `contentHtml`, `title`, `recipient`, or internal PII. |

---

## 2. Deployment Modes: Starter Tier vs. User-Owned GCP Project

### Mode A: AI Studio Starter Tier (Current Preview Project `algebraic-lambda-2szp9`)
- Firestore database ID: `ai-studio-3c67f2ff-8a82-44c7-b243-1a15676c62fc`.
- AI Studio Starter Tier projects are Google-hosted; the container service account does not possess direct `roles/datastore.user` IAM privileges, so `firebase-admin` SDK writes are intentionally **not** used in Starter Tier mode.
- Express routes execute atomic Firestore REST `documents:commit` transactions using the caller's verified Firebase ID token (`req.idToken`), which causes Firestore Security Rules to evaluate every mutation alongside server validation.

### Mode B: User-Owned Production GCP Project (`FIREBASE_ADMIN_ENABLED=true`)
- When deployed to an LHSE-owned GCP / Firebase project with Application Default Credentials (`roles/datastore.user`), setting `FIREBASE_ADMIN_ENABLED=true` enables privileged server writes so client-side Firestore rules for `documents` status transitions, `sequences`, `signedSnapshots`, `issuedSnapshots`, `verificationTokens`, and `orgSettings` can optionally be locked down to `allow write: if false;` (server-only Admin SDK).
- Never store or commit JSON service account private keys in the repository; rely on Cloud Run / GCE Workload Identity / ADC.

---

## 3. Authentication & Admin Bootstrap
- **Zero Hardcoded Personal Emails**: No email literal is hardcoded in client code, server middleware, or `firestore.rules`.
- **Server Bootstrap**: `BOOTSTRAP_ADMIN_EMAILS` environment variable (comma-separated verified emails) grants initial bootstrap capability only during authenticated server session resolution (`/api/auth/session`) or via pre-seeded `admins/{uid}` documents.
- **Role Resolution Order**:
  1. Presence of `admins/{uid}` document -> `'admin'`
  2. Verified `users/{uid}.role` (`'staff' | 'reviewer' | 'executive' | 'admin'`) when `active !== false`
  3. Server `BOOTSTRAP_ADMIN_EMAILS` match (verified email only) -> provisions/grants `'admin'` via `/api/auth/session`

---

## 4. Immutable Snapshots & HMAC-SHA256 Key Rotation

### Canonical Serialization
To eliminate delimiter-injection risks (e.g., `|` characters in titles or HTML), V3.0 serializes snapshot payloads using recursive deterministic sorted-key JSON (`canonicalSerialize` in `server/security.ts`) covering:
- `snapshotId`
- `documentId`
- `docNumber`
- `registryCode`
- `title`
- `docType`
- `department`
- `recipient`
- `references`
- `contentHtml`
- `version`
- `signerUid`
- `signedAt`
- `signingKeyId`

### Key Rotation Registry
- Configure multiple signing keys via `DOCUMENT_SIGNING_KEYS` (JSON object `{ "lhse-k2": "<secret>=32+chars", "lhse-k1": "<old-secret>" }`) and `DOCUMENT_SIGNING_ACTIVE_KEY_ID="lhse-k2"`, with fallback to single `DOCUMENT_SIGNING_SECRET` (key ID `default`).
- Verification looks up `signingKeyId` from the snapshot/token and validates using `crypto.timingSafeEqual`.
- **Important Legal Notice**: HMAC-SHA256 integrity proofs verify internal platform tamper-evidence and authenticity within LHSE Smart Document AI. They are **explicitly distinct** from legally qualified X.509 PKI digital signatures issued by a national Certificate Authority under Lao PDR electronic signature law.

### Immutable Snapshot Collections
- `signedSnapshots/{snapshotId}`: Created atomically by `POST /api/documents/sign-hash`. Rules: `allow update, delete: if false;`.
- `issuedSnapshots/{snapshotId}`: Created atomically by `POST /api/documents/register` (when issued or registered). Rules: `allow update, delete: if false;`.
- `A4DocumentPreview.tsx` and `exportDocx.ts` render and export from the immutable snapshot (`GET /api/documents/:id/snapshot`) whenever a document is `signed`, `registered`, `issued`, `archived`, or `revoked`.

---

## 5. Public QR Verification Taxonomy
`GET /api/verify/:token` checks `verificationTokens/{token}`, resolves the bound `issuedSnapshot` (or `signedSnapshot`), recomputes & verifies the HMAC-SHA256 proof in constant time, and returns one of 6 explicit states:
1. `valid` — Active officially issued document whose snapshot HMAC proof passed constant-time verification.
2. `revoked` — Document or token has been formally revoked by an executive/admin (displays `revokedAt` and non-confidential reason if public).
3. `superseded` — Token has been superseded by a newer issued version (`supersededByToken`).
4. `not_officially_issued` — Document has an internal draft/signed proof token (`pending`) but has not completed official issuance.
5. `integrity_check_failed` — Snapshot missing, mismatched, or HMAC recomputation failed.
6. `not_found` — Unknown token.

---

## 6. Confidential AI Governance
- Documents with `priority === 'confidential'` cannot invoke `/api/ai/draft` or `/api/ai/refine` unless:
  1. `orgSettings/default.allowConfidentialAi === true` (checked server-side in Firestore), AND
  2. For existing documents (`documentId`), the **database record's** `priority` is checked server-side (preventing client payload spoofing), AND
  3. Explicit per-document `confidentialAiApproved === true` confirmation is supplied.
- Gemini `usageMetadata` token counts are logged without prompt bodies or PII.
