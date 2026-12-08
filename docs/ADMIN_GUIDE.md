# LHSE Smart Document AI V3.0 — System Administrator Guide

## 1. Admin Console Capabilities (`/admin`)
Accessible only to users with `role === 'admin'`:
- **Organization Settings**: Configure bilingual org names, document numbering format (`{PREFIX}-{DEPT}-{YEAR}-{SEQ}` with live preview), fiscal year, default retention years, confidential AI guardrails, and A4 page margins.
- **Departments, Divisions & Positions**: Maintain LHSE organizational hierarchy across `departments`, `divisions`, and `positions`.
- **Employee Directory & Bulk CSV Import**: Parse, validate, and import employee records via `/api/admin/employees/import`. Required columns: `employeeCode`, `fullNameLo`, `fullNameEn`, `email`, `departmentCode`, `divisionCode`, `positionTitle`, `defaultRole`.
- **Users & RBAC**: Promote/demote roles (`staff`, `reviewer`, `executive`, `admin`) and deactivate accounts via server-verified endpoints (`/api/admin/users/:uid/role`) with self-demotion protection.
- **Workflow Policy (`workflowConfigs/default`)**: Control `requireReviewerBeforeExecutive`, `requireExecutiveConsentForProof`, `autoAssignRegistryOnIssue`, and `allowSelfReview` (defaults to `false`).
- **AI & Security Telemetry**: Monitor per-user Gemini token consumption (`aiUsage`), active model (`GEMINI_MODEL`), and active HMAC `signingKeyId` without exposing secrets.
- **Audit Logs & Retention**: Filter immutable `auditLogs` and review archival retention periods across LHSE documents.

## 2. Bootstrap Admin & Role Assignment
- Set `BOOTSTRAP_ADMIN_EMAILS` (comma-separated) on the server environment so initial administrators can claim admin privileges safely via `/api/auth/session`.
- Subsequent admin role assignments should be managed from **Administration → Users & RBAC**.

## 3. Key Rotation (`DOCUMENT_SIGNING_KEYS`)
- Provide multiple named HMAC keys in `DOCUMENT_SIGNING_KEYS` (JSON object mapping `keyId -> secret >= 32 chars`) and specify `DOCUMENT_SIGNING_ACTIVE_KEY_ID` for new proofs.
- Keep retired keys in `DOCUMENT_SIGNING_KEYS` so historical QR verification tokens continue to verify cleanly against their stored `signingKeyId`.
