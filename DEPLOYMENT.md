# LHSE Smart Document AI V2.0 — Deployment & Operations Guide

## 1. Prerequisites
- Node.js `v22+`
- Firebase project (`algebraic-lambda-2szp9`, database `ai-studio-3c67f2ff-8a82-44c7-b243-1a15676c62fc`)
- Required environment secrets in production (`NODE_ENV=production`):
  - `GEMINI_API_KEY`: Google Gemini API key (server-side only; never exposed to browser).
  - `DOCUMENT_SIGNING_SECRET`: Persistent random hex string (`>= 32` characters) used for HMAC-SHA256 integrity proofs. Production startup fails closed if omitted.
  - `GEMINI_MODEL`: Optional (`gemini-4-hydrogen` or `gemini-3.1-flash-lite`).
  - `AI_RATE_LIMIT_MAX`: Optional per-user 15-minute AI quota (default `30`).
  - `AI_TIMEOUT_MS`: Optional Gemini request timeout in ms (default `35000`).

## 2. Build, Lint, and Test Commands
```bash
npm install
npm run lint         # TypeScript strict check (tsc --noEmit)
npm run rules:lint   # Lint Firestore security rules (eslint firestore.rules)
npm test             # Run automated security, workflow, DOCX, and schema test suite
npm run build        # Build Vite production frontend bundle into dist/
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
After reviewing `firestore.rules` and `DRAFT_firestore.rules` (only when explicitly authorized):
```bash
firebase deploy --only firestore:rules
```
Or deploy via AI Studio `DeployRules` once authorized.

## 5. Integrity Proof Disclaimer
LHSE Smart Document AI computes **HMAC-SHA256 cryptographic integrity proofs** bound to the stored Firestore document version, executive signer identity, and timestamp. These proofs detect tampering and verify authenticity within LHSE systems, and are distinct from legally recognized qualified certificate-based PKI digital signatures.
