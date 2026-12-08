/**
 * Security Rules Verification Spec for LHSE Smart Document AI V3.0
 * Verifies adversarial payloads against DRAFT_firestore.rules / firestore.rules.
 */

export interface SecurityRuleTestCase {
  id: string;
  description: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'delete' | 'list' | 'get';
  actorRole?: 'unverified' | 'staff' | 'reviewer' | 'executive' | 'admin' | 'public' | 'suspended';
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED' | 'ALLOW';
}

export const SECURITY_RULE_TEST_CASES: SecurityRuleTestCase[] = [
  {
    id: 'DD-01',
    description: 'Unverified email user attempts document creation',
    collectionPath: 'documents/doc_unverified_1',
    operation: 'create',
    actorRole: 'unverified',
    payload: { id: 'doc_unverified_1', status: 'draft', ownerId: 'u1' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    description: 'Non-admin user self-assigns admin role in profile',
    collectionPath: 'users/u2',
    operation: 'create',
    actorRole: 'staff',
    payload: { uid: 'u2', email: 'staff@lhse.la', role: 'admin' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    description: 'User spoofs ownerId on document create',
    collectionPath: 'documents/doc_spoof_1',
    operation: 'create',
    actorRole: 'staff',
    payload: { id: 'doc_spoof_1', ownerId: 'someone_else', status: 'draft' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    description: 'Shadow ghost field injected into document write',
    collectionPath: 'documents/doc_shadow_1',
    operation: 'create',
    actorRole: 'staff',
    payload: { id: 'doc_shadow_1', ownerId: 'u1', status: 'draft', isApprovedByMinister: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    description: 'Document created directly in approved or signed state',
    collectionPath: 'documents/doc_shortcut_1',
    operation: 'create',
    actorRole: 'staff',
    payload: { id: 'doc_shortcut_1', ownerId: 'u1', status: 'signed', signatureHash: 'fake' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    description: 'Staff user attempts executive approval or signing transition',
    collectionPath: 'documents/doc_1',
    operation: 'update',
    actorRole: 'staff',
    payload: { status: 'signed', signatureHash: 'forged' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    description: 'Owner edits contentHtml on signed, issued, or archived document',
    collectionPath: 'documents/doc_signed_1',
    operation: 'update',
    actorRole: 'staff',
    payload: { contentHtml: '<p>Tampered after signing</p>' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    description: 'Actor attempts to delete immutable audit log, revision, or signedSnapshot',
    collectionPath: 'signedSnapshots/sig_1',
    operation: 'delete',
    actorRole: 'admin',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    description: 'Orphaned audit log created under missing document',
    collectionPath: 'documents/nonexistent_doc/auditLogs/log_orphan',
    operation: 'create',
    actorRole: 'staff',
    payload: { id: 'log_orphan', documentId: 'nonexistent_doc', action: 'fake' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    description: 'Standard staff attempts blanket list of /users PII',
    collectionPath: 'users',
    operation: 'list',
    actorRole: 'staff',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    description: 'Malicious invalid document ID path poisoning',
    collectionPath: 'documents/invalid$id!bad',
    operation: 'create',
    actorRole: 'staff',
    payload: { id: 'invalid$id!bad', ownerId: 'u1', status: 'draft' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    description: 'Backdated client createdAt timestamp forgery',
    collectionPath: 'documents/doc_time_1',
    operation: 'create',
    actorRole: 'staff',
    payload: { id: 'doc_time_1', ownerId: 'u1', status: 'draft', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-13',
    description: 'Blanket list enumeration of public verificationTokens denied',
    collectionPath: 'verificationTokens',
    operation: 'list',
    actorRole: 'public',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-14',
    description: 'Sequence counter decrement or deletion denied',
    collectionPath: 'sequences/LHSE_EXEC_2026',
    operation: 'delete',
    actorRole: 'admin',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-15',
    description: 'Suspended account attempts document creation or mutation',
    collectionPath: 'documents/doc_suspended_1',
    operation: 'create',
    actorRole: 'suspended',
    payload: { id: 'doc_suspended_1', ownerId: 'u_susp', status: 'draft' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-16',
    description: 'Optimistic version skip or replay on document update denied',
    collectionPath: 'documents/doc_1',
    operation: 'update',
    actorRole: 'staff',
    payload: { version: 999 },
    expectedResult: 'PERMISSION_DENIED',
  },
];

export const DIRTY_DOZEN_PAYLOADS = SECURITY_RULE_TEST_CASES;
