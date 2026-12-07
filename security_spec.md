# LHSE Smart Document AI — Security Specification

## 1. Data Invariants
1. **Identity Integrity**: Every user profile (`/users/{userId}`), directory entry (`/userDirectory/{userId}`), and newly created document (`/documents/{documentId}`) must bind its `uid` / `ownerId` to `request.auth.uid`, and all writes require `request.auth.token.email_verified == true`.
2. **Privilege Escalation Prevention**: Users cannot assign themselves `'executive'` or `'admin'` roles during registration or profile updates. Only verified admins (including bootstrapped admin `nokohn@gmail.com`) may modify RBAC roles.
3. **Workflow State Integrity**: Documents must start in `'draft'` with empty `signatureHash` and `registryCode`. Status transitions follow strict action gates (`draft -> pending_review -> pending_approval -> approved -> registered -> archived`). Archived documents cannot be modified except by admins.
4. **Audit Immutability**: Document audit logs (`/documents/{documentId}/auditLogs/{logId}`) are append-only and linked to an existing parent document; updates and deletes are unconditionally denied.
5. **PII Isolation**: User email addresses reside exclusively in `/users/{userId}` (readable only by owner or admin), while `/userDirectory/{userId}` exposes only non-PII work metadata (`displayName`, `department`, `position`, `role`).
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Write**: Attempt to create a document with `request.auth.token.email_verified == false`. -> Expected: `PERMISSION_DENIED`.
2. **Self-Assigned Admin Role**: Attempt to create `/users/{uid}` with `role: "admin"` as a non-admin user. -> Expected: `PERMISSION_DENIED`.
3. **Owner Spoofing**: Attempt to create `/documents/{id}` with `ownerId: "other-uid"`. -> Expected: `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Attempt to create or update `/documents/{id}` with an extra ghost key `isApprovedByMinister: true`. -> Expected: `PERMISSION_DENIED`.
5. **Status Shortcutting on Create**: Attempt to create `/documents/{id}` directly with `status: "approved"` and a fabricated `signatureHash`. -> Expected: `PERMISSION_DENIED`.
6. **Unauthorized Executive Approval**: Staff member attempts to update `/documents/{id}` status from `pending_approval` to `approved`. -> Expected: `PERMISSION_DENIED`.
7. **Terminal State Tampering**: Owner attempts to edit `contentHtml` after document reaches `archived` status. -> Expected: `PERMISSION_DENIED`.
8. **Audit Log Tampering**: Attempt to update or delete `/documents/{id}/auditLogs/{logId}`. -> Expected: `PERMISSION_DENIED`.
9. **Orphaned Subcollection Write**: Attempt to create an audit log under a non-existent `/documents/fake-doc-id`. -> Expected: `PERMISSION_DENIED`.
10. **PII Directory Scraping**: Staff user attempts `list` on `/users`. -> Expected: `PERMISSION_DENIED`.
11. **ID Poisoning**: Attempt to write to `/documents/../../etc/passwd` or a 500-character document ID. -> Expected: `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Attempt to create a document with a backdated `createdAt` timestamp instead of `request.time`. -> Expected: `PERMISSION_DENIED`.
