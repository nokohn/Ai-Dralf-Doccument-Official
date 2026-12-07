# LHSE Smart Document AI V2.0 — Baseline Audit Report

## 1. Existing V1.0 Functionality Inventory
- **Authentication & RBAC**: Firebase Google Sign-In (`AuthContext.tsx`) with verified-email enforcement (`firestore.rules`), private `/users/{uid}` PII profile, non-PII `/userDirectory/{uid}` lookup, and 4 roles (`staff`, `reviewer`, `executive`, `admin`) with bootstrapped admin `nokohn@gmail.com`.
- **Document Lifecycle & Storage**: Firestore-backed `/documents/{id}` with subcollections `auditLogs` and `attachments`, supporting 6 document types and 7 statuses (`draft`, `pending_review`, `pending_approval`, `approved`, `rejected`, `registered`, `archived`).
- **Gemini AI Integration**: Express REST endpoints (`/api/ai/draft`, `/api/ai/refine`, `/api/config/ai`) using `@google/genai` (`gemini-4-hydrogen`, `gemini-3.1-flash-lite`) with JSON schema responses and Firebase ID token verification (`server/authMiddleware.ts`).
- **Editor, A4 Preview & Export**: Tiptap v3 basic editor (`RichTextEditor.tsx`), Lao PDR A4 document preview (`A4DocumentPreview.tsx`), QR code rendering, and basic `docx` export (`exportDocx.ts`).
- **Timeline & Notifications**: Live Firestore `DocumentHistory.tsx` timeline and top-bar notification popover.

## 2. Identified Security Risks & Gaps (Addressed in V2.0)
1. **Ephemeral Signing Secret & Unverified Client Payload (`POST /api/documents/sign-hash`)**: V1 silently fell back to a random secret on every restart and hashed client-submitted `docNumber`, `title`, and `contentHtml` without verifying stored Firestore document state, assigned signer authority, version lock, or consent.
2. **Terminology Accuracy**: Integrity hashes must be explicitly labeled as **HMAC-SHA256 Integrity Proofs**, not legally binding qualified PKI digital signatures.
3. **Non-Transactional Client Writes**: V1 `DocumentRepository.ts` performed sequential `setDoc`/`updateDoc` calls without Firestore `runTransaction` or `writeBatch`, creating partial-write risks between documents, audit logs, notifications, and counters.
4. **Random Document Numbering**: V1 used `Math.floor(100 + Math.random() * 899)` instead of atomic sequential organization/department/year counters (`LHSE-DEPT-YYYY-0001`).
5. **Missing Confidentiality & Rate-Limit Controls on Gemini Endpoints**: `/api/ai/*` lacked per-user rate limiting, request timeouts, confidential-document authorization checks, anti-fabrication guardrails, and untrusted reference sandboxing.
6. **Limited Document Types & Workflow States**: V1 had 6 types and 7 states instead of >=20 shared types and 13 enterprise workflow states (including `pending_signature`, `signed`, `issued`, `revoked`, `submitted`, `returned_for_revision`).
7. **Plain-Text DOCX Export & Missing Public Verification Route**: V1 `exportDocx.ts` flattened HTML into plain paragraphs without tables, formatting, or A4 margins; QR pointed to `/registry?verify=...` behind auth instead of a dedicated public `/verify/:token` endpoint and page.
8. **Missing Enterprise Admin & Analytics Modules**: V1 lacked dedicated Organization/Department Management, Stamp Management, Workflow Config, Security & Audit Dashboard, Digital Archive view, Full Notification Center, Template versioning/DOCX import, and dedicated Reports & Analytics export.

## 3. V2.0 Implementation Priorities
1. **P0**: Harden backend token/authority/consent signing, Firestore REST atomic verification, persistent production secret enforcement, Gemini rate limiting/timeouts/confidentiality guards, and Firestore security rules + automated tests.
2. **P1**: Single-source `21` document types + `13`-state workflow matrix, Firestore `runTransaction`/`writeBatch` repository with optimistic concurrency and atomic sequence counters.
3. **P1**: Public `/verify/:token` verification flow (zero confidential leakage), rich recursive HTML-to-DOCX export, upgraded A4 preview with configurable margins & draft watermark, Smart Editor V2 (tables, fonts, spacing, find/replace, AI diff review).
4. **P2**: Complete Admin & Enterprise modules (Organizations, Departments, Employees, Roles, Workflow Config, Stamps, Archive, Notification Center, Templates V2 + DOCX import, Reports & Analytics with CSV export).
