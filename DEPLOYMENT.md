# LHSE Smart Document AI V3.0 — Deployment & Operations Guide

## 1. Prerequisites
- **Node.js** `v22+`
- **Java JRE 17+** (required only when running local Firebase Firestore Emulator tests)
- **Firebase Project**: `algebraic-lambda-2szp9`, Firestore database `ai-studio-3c67f2ff-8a82-44c7-b243-1a15676c62fc`
- **Required Server Environment Variables (`NODE_ENV=production`)**:
  - `GEMINI_API_KEY`: Google Gemini API key (server-side only; never exposed to browser).
  - `DOCUMENT_SIGNING_SECRET` or `DOCUMENT_SIGNING_KEYS`:
    - Single key: `DOCUMENT_SIGNING_SECRET` (`>= 32` characters).
    - Zero-downtime rotation: `DOCUMENT_SIGNING_KEYS='{"k2026":"<32+ chars>","k2025":"<32+ chars>"}'` + `DOCUMENT_SIGNING_ACTIVE_KEY_ID="k2026"`.
    - Production startup fails closed if no valid 32+ character signing key is configured.
  - `BOOTSTRAP_ADMIN_EMAILS`: Comma-separated list of authorized initial administrator emails.
  - `GEMINI_MODEL`: Optional (`gemini-4-hydrogen` or `gemini-3.1-flash-lite`).
  - `AI_RATE_LIMIT_MAX`: Optional per-user 15-minute AI quota (default `30`).
  - `AI_TIMEOUT_MS`: Optional Gemini request timeout in ms (default `35000`).
  - `FIREBASE_ADMIN_ENABLED`: Optional (`true` if Firebase Admin SDK service-account credentials are configured; defaults to authenticated Firestore REST mode for Firebase Starter / Blaze compatibility).

## 2. Build, Lint, and Test Commands
```bash
npm install
npm run lint           # TypeScript strict check (tsc --noEmit)
npm run rules:lint     # Lint Firestore security rules (eslint firestore.rules)
npm test               # Run V3 security, workflow, snapshot, DOCX, and schema tests
npm run test:emulator  # Run Firestore Emulator security test suite (requires Java 17+ & Firebase Emulator)
npm run build          # Build Vite production frontend bundle into dist/
```

## 3. Running in Development vs. Production
- **Development (Port 3000)**:
  ```bash
  npm run dev
  ```
- **Production**:
  ```bash
  npm run build
  DOCUMENT_SIGNING_SECRET="<your-persistent-secret>" GEMINI_API_KEY="<your-key>" npm start
  ```

## 4. Firestore Security Rules Deployment
`firestore.rules` and `DRAFT_firestore.rules` must remain byte-identical. After explicit authorization:
```bash
firebase deploy --only firestore:rules
```

## 5. Integrity Proof & PDF Export Disclosures
- **Integrity Proof**: LHSE Smart Document AI computes **HMAC-SHA256 cryptographic integrity proofs** (`HMAC-SHA256-INTEGRITY-PROOF`) bound to immutable signed/issued document snapshots, `signingKeyId`, executive signer UID, and timestamp. This provides tamper detection inside LHSE systems and is distinct from legally recognized qualified certificate-based X.509 PKI digital signatures.
- **PDF Export**: Official PDF generation uses the browser's native print engine (`Print / Save as PDF`) styled with `@media print` A4 page margins and multi-page signature protection.
