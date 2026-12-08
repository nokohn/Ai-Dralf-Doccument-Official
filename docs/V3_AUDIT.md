# LHSE Smart Document AI — V2.0 to V3.0 Baseline Audit

Organization: **Lao Holding State Enterprise (LHSE)**, Lao PDR  
Audit Target: `Ai-Dralf-Doccument-Official-main` (V2.0) -> **V3.0**

---

## 1. Verified V2.0 Baseline State
- TypeScript check (`npm run lint` / `tsc --noEmit`): **0 errors**
- Unit tests (`npm test` / `tsx --test tests/*.test.ts`): **8/8 passing**
- Security rules lint (`npm run rules:lint` / `eslint firestore.rules`): **0 errors**
- Core runtime: React 19, Vite 8, Tailwind CSS v4, Express, `@google/genai ^3.7.0`, Firebase Auth + Firestore (`algebraic-lambda-2szp9`, database `ai-studio-3c67f2ff-8a82-44c7-b243-1a15676c62fc`), Tiptap 3, `docx 9`, `recharts 3`, `sweetalert2 11`.
- Container environment note: `firebase-tools` (`15.37.0`) is installed, **Java runtime is absent (`java: not found`)** so Firebase Local Emulator cannot run inside the sandbox container; emulator tests must be authored cleanly and executed in a JRE 17+ CI/local environment.

---

## 2. Critical V2.0 Findings & Gaps Addressed in V3.0

### P0 — Security, Auth, Workflow, Snapshots & Verification
1. **Hardcoded Admin Email (`nokohn@gmail.com`)**:
   - Present in `firestore.rules`, `DRAFT_firestore.rules`, `server/authMiddleware.ts`, and `src/contexts/AuthContext.tsx`.
   - **V3.0 Fix**: Remove all hardcoded personal email literals. Use `BOOTSTRAP_ADMIN_EMAILS` server env var, `admins/{uid}` Firestore documents, and `/api/auth/session` role resolution for bootstrap/admin resolution.
2. **Client-Side Workflow & Admin Mutations**:
   - `DocumentRepository.transitionStatus()` still performs direct client-side `runTransaction` updates for non-sign/non-register status transitions; `AdminCenterPage.tsx` writes directly to `orgSettings`, `departments`, `stamps`, `workflowConfigs`, `users`, and `userDirectory`.
   - **V3.0 Fix**: Centralize all workflow transitions through `POST /api/documents/:id/transition` backed by `server/workflowEngine.ts` (enforcing `workflowConfigs` rules such as `requireReviewerBeforeExecutive`, `allowSelfReview`, required comments on return/reject/revoke, `expectedVersion`, and idempotency keys). Route admin governance mutations through `/api/admin/*` endpoints.
3. **Non-Canonical Integrity Serialization & Missing Key Rotation / Immutable Snapshots**:
   - `server/security.ts` previously concatenated payload fields with `|` (`buildCanonicalIntegrityPayload`), lacked `signingKeyId` key rotation, and lacked `crypto.timingSafeEqual` verification. Signed/issued documents had no dedicated immutable `signedSnapshots/{snapshotId}` or `issuedSnapshots/{snapshotId}` records.
   - **V3.0 Fix**: Canonical sorted-key JSON serialization (`canonicalSerialize`), key registry supporting `DOCUMENT_SIGNING_KEYS` + `DOCUMENT_SIGNING_ACTIVE_KEY_ID` + `DOCUMENT_SIGNING_SECRET`, constant-time HMAC verification, and immutable `signedSnapshots` + `issuedSnapshots` Firestore collections (`allow update, delete: if false`).
4. **Public QR Verification (`/api/verify/:token`) Depth**:
   - V2.0 only read `verificationTokens/{token}` without verifying the stored/recomputed proof against the immutable `issuedSnapshot`.
   - **V3.0 Fix**: Bind tokens to `issuedSnapshotId` and `signingKeyId`, verify HMAC integrity proof in constant time via `/api/verify/:token`, and return full taxonomy: `'valid' | 'revoked' | 'superseded' | 'not_found' | 'not_officially_issued' | 'integrity_check_failed'`.
5. **Sequential Registry Format Enforcement**:
   - V2.0 ignored `orgSettings.docNumberFormat` when assembling registry codes and lacked `idempotencyKey` protection against duplicate increments on retries.
   - **V3.0 Fix**: Format configurable pattern (`{PREFIX}`, `{DEPT}`, `{YEAR}`, `{SEQ}`), enforce atomic `sequences/{seqId}` + `idempotencyKeys/{keyHash}`, and supersede prior verification tokens if re-issued.

### P1 — Gemini AI V3, AI Studio Workspace, Editor/Exports & Templates
1. **AI Service & Confidentiality Guard**:
   - Add `usageMetadata` token telemetry logging (server logs only, never raw secrets/prompts), `AbortController` propagation from client requests, `rewrite_selection` action, and server-side DB verification of document priority + `orgSettings/default.allowConfidentialAi`.
2. **AI Studio 3-Panel Workspace**:
   - Upgrade `AiStudioPage.tsx` from a 2-column form+preview into a collapsible 3-panel enterprise workspace on desktop (`Input` | `Live Editable A4 Draft Canvas` | `Gemini AI Assistant` with diff accept/reject, rewrite, translate, summarize, missing-field warnings) and responsive mobile tabs (`Input`, `Editor`, `AI Assistant`).
3. **Snapshot-Backed Preview & Export**:
   - Ensure `A4DocumentPreview.tsx` and `exportDocx.ts` render/export from immutable `issuedSnapshot` / `signedSnapshot` when status is `signed`, `registered`, `issued`, `archived`, or `revoked`. Add explicit Print-to-PDF disclosure.
4. **Templates V3**:
   - Add category filters covering all 21 official types, persistent favorites, dynamic `{{PLACEHOLDER}}` fill-in modal with required-field validation, version increments, admin publish/deactivate controls, explicit DOCX unsupported-element caveat, and clear "System Sample Template" labeling.

### P2 — Enterprise Modules, Smart Office Layer & Documentation
1. **Admin Center V3**: Expand tabs to cover Organization Profile, Departments, Divisions, Positions, Employee Directory (with validated CSV master import + preview), Users/RBAC, Workflow Config, Document Numbering, Stamp Management, AI Config, Security Config, Audit Logs viewer, and Retention/Backup Policies.
2. **Notifications, Archive, Reports & Dashboard V3**: Add overdue/deadline reminder synthesis in `NotificationsPage.tsx`, retention period/related doc IDs/confidentiality filtering in `ArchivePage.tsx`, enhanced CSV/reporting in `ReportsPage.tsx`, and V3.0 branding across all pages.
3. **Smart Office Integration Adapter**: Provide typed interface contract in `src/integrations/smartOffice.ts` and architecture spec in `docs/SMART_OFFICE_INTEGRATION.md` without inventing live external endpoints.
