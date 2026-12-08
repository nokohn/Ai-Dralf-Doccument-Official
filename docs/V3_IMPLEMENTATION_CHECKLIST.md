# LHSE Smart Document AI V3.0 — Implementation Checklist

## P0 — Security, Central Workflow Engine, Immutable Snapshots & Verification
- [ ] Remove hardcoded `'nokohn@gmail.com'` from `firestore.rules`, `DRAFT_firestore.rules`, `server/authMiddleware.ts`, and `src/contexts/AuthContext.tsx`
- [ ] Replace with `BOOTSTRAP_ADMIN_EMAILS`, `admins/{uid}`, and `GET /api/auth/session` role verification
- [ ] Implement canonical JSON serialization, key rotation (`DOCUMENT_SIGNING_KEYS`, `DOCUMENT_SIGNING_ACTIVE_KEY_ID`, `DOCUMENT_SIGNING_SECRET`), and `crypto.timingSafeEqual` verification in `server/security.ts`
- [ ] Create `server/workflowEngine.ts` enforcing `workflowConfigs` (`requireReviewerBeforeExecutive`, `allowSelfReview`, `requireExecutiveConsentForProof`), assigned actors, required comments, optimistic `expectedVersion`, and idempotency keys
- [ ] Add `POST /api/documents/:id/transition` and route `DocumentRepository.transitionStatus` through server API
- [ ] Upgrade `POST /api/documents/sign-hash` to create immutable `signedSnapshots/{snapshotId}` with `signingKeyId`
- [ ] Upgrade `POST /api/documents/register` to format `orgSettings.docNumberFormat`, create immutable `issuedSnapshots/{snapshotId}`, bind `verificationTokens/{token}`, and handle `idempotencyKey` / `superseded` tokens
- [ ] Upgrade `POST /api/documents/revoke` and `GET /api/verify/:token` (constant-time proof verification + full 6-state taxonomy + rate limiting + zero PII leakage)
- [ ] Add server-side `/api/admin/*` endpoints & `GET /api/documents/:id/snapshot`
- [ ] Synchronize `firestore.rules`, `DRAFT_firestore.rules`, `firebase-blueprint.json`, `security_spec.md`, and `firestore.rules.test.ts` + add `@firebase/rules-unit-testing` suite

## P1 — Gemini AI V3, Workspace UI/UX, Smart Editor, Exports & Templates
- [ ] Upgrade `server/geminiService.ts`: `rewrite_selection`, server-side DB confidentiality check, `usageMetadata` tracking, client abort support, no unsupported Gemini 4 params
- [ ] Upgrade `src/pages/AiStudioPage.tsx`: collapsible 3-panel desktop workspace (`Input` | `Live A4 Canvas` | `AI Assistant` with diff review) + mobile tabs
- [ ] Upgrade `src/components/RichTextEditor.tsx`, `src/components/A4DocumentPreview.tsx`, `src/pages/DocumentEditorPage.tsx`, and `src/utils/exportDocx.ts` for snapshot-locked preview/export and multi-page print clarity
- [ ] Upgrade `src/pages/TemplatesPage.tsx`: 21-type categories, favorites, `{{PLACEHOLDER}}` fill-in validation, versioning, publish/deactivate controls, DOCX caveat & sample labels

## P2 — Enterprise Modules, Smart Office Integration & Production Docs
- [ ] Upgrade `src/pages/AdminCenterPage.tsx`: Org Profile, Departments, Divisions, Positions, Employee Directory CSV import, Users/RBAC, Workflow, Numbering, Stamps, AI/Security, Audit Logs, Retention/Backup
- [ ] Upgrade `VerifyTokenPage.tsx`, `NotificationsPage.tsx` (deadline alerts), `ArchivePage.tsx` (retention/related docs), `ReportsPage.tsx`, `DashboardPage.tsx`, `AppShell.tsx`, `translations.ts`
- [ ] Add `src/integrations/smartOffice.ts` & `docs/SMART_OFFICE_INTEGRATION.md`
- [ ] Update `DEPLOYMENT.md`, `.env.example`, and create `docs/USER_GUIDE_LO.md`, `docs/ADMIN_GUIDE.md`
- [ ] Final verification: `npm run lint`, `npm run rules:lint`, `npm test`, `npm run build`, live HTTP checks
