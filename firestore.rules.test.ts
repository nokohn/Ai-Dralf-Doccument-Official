/**
 * Security Rules Verification Spec for LHSE Smart Document AI
 * Verifies the 12 adversarial payloads against DRAFT_firestore.rules / firestore.rules.
 */

export interface DirtyDozenCase {
  id: string;
  description: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'delete' | 'list' | 'get';
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    description: 'Unverified email user attempts document creation',
    collectionPath: 'documents/doc_unverified_1',
    operation: 'create',
    payload: { id: 'doc_unverified_1', status: 'draft', ownerId: 'u1' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    description: 'Non-admin user self-assigns admin role in profile',
    collectionPath: 'users/u2',
    operation: 'create',
    payload: { uid: 'u2', email: 'staff@lhse.la', role: 'admin' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    description: 'User spoofs ownerId on document create',
    collectionPath: 'documents/doc_spoof_1',
    operation: 'create',
    payload: { id: 'doc_spoof_1', ownerId: 'someone_else', status: 'draft' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    description: 'Shadow ghost field injected into document write',
    collectionPath: 'documents/doc_shadow_1',
    operation: 'create',
    payload: { id: 'doc_shadow_1', ownerId: 'u1', status: 'draft', isApprovedByMinister: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    description: 'Document created directly in approved state',
    collectionPath: 'documents/doc_shortcut_1',
    operation: 'create',
    payload: { id: 'doc_shortcut_1', ownerId: 'u1', status: 'approved', signatureHash: 'fake' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    description: 'Staff user attempts executive approval transition',
    collectionPath: 'documents/doc_1',
    operation: 'update',
    payload: { status: 'approved', signatureHash: 'forged' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    description: 'Owner edits archived document content',
    collectionPath: 'documents/doc_archived_1',
    operation: 'update',
    payload: { contentHtml: '<p>Tampered</p>' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    description: 'Actor attempts to delete immutable audit log',
    collectionPath: 'documents/doc_1/auditLogs/log_1',
    operation: 'delete',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    description: 'Orphaned audit log created under missing document',
    collectionPath: 'documents/nonexistent_doc/auditLogs/log_orphan',
    operation: 'create',
    payload: { id: 'log_orphan', documentId: 'nonexistent_doc', action: 'fake' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    description: 'Standard staff attempts blanket list of /users PII',
    collectionPath: 'users',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    description: 'Malicious invalid document ID path poisoning',
    collectionPath: 'documents/invalid$id!bad',
    operation: 'create',
    payload: { id: 'invalid$id!bad', ownerId: 'u1', status: 'draft' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    description: 'Backdated client createdAt timestamp forgery',
    collectionPath: 'documents/doc_time_1',
    operation: 'create',
    payload: { id: 'doc_time_1', ownerId: 'u1', status: 'draft', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
];
