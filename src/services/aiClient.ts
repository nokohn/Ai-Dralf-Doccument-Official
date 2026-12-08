import { auth } from '../lib/firebase';
import type {
  DepartmentRecord,
  DigitalStampRecord,
  DivisionRecord,
  DocumentLanguage,
  DocumentPriority,
  DocumentStatus,
  DocumentType,
  EmployeeDirectoryRecord,
  ImmutableDocumentSnapshot,
  IntegrityProofType,
  OrgSettings,
  PositionRecord,
  UserRole,
  VerificationStatus,
  WorkflowConfigRecord,
} from '../types/document';

async function authHeaders(): Promise<Record<string, string>> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required before invoking server API.');
  }
  const token = await currentUser.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export interface DraftApiRequest {
  docType: DocumentType;
  language: DocumentLanguage;
  department: string;
  recipient: string;
  subject: string;
  keyPoints: string;
  references?: string;
  referenceDocumentText?: string;
  templateStructureHtml?: string;
  priority?: DocumentPriority;
  confidentialAiApproved?: boolean;
  tone: 'formal' | 'executive' | 'urgent';
  modelOverride?: string;
}

export interface DraftApiResponse {
  title: string;
  titleEn: string;
  contentHtml: string;
  summary: string;
  suggestedTags: string[];
  missingFieldsWarnings: string[];
  modelUsed: string;
  usage?: {
    promptTokens: number;
    candidateTokens: number;
    totalTokens: number;
  };
}

export async function requestAiDraft(
  payload: DraftApiRequest,
  options?: { signal?: AbortSignal }
): Promise<DraftApiResponse> {
  const res = await fetch('/api/ai/draft', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
    signal: options?.signal,
  });
  const data = (await res.json()) as DraftApiResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `AI draft failed (${res.status})`);
  }
  return data;
}

export type RefineAction =
  | 'polish_formal'
  | 'fix_spelling_lao'
  | 'shorten'
  | 'expand'
  | 'rewrite_selection'
  | 'translate_en'
  | 'translate_lo'
  | 'bilingual_parallel'
  | 'summarize'
  | 'compliance_check';

export interface RefineApiResponse {
  contentHtml: string;
  summary?: string;
  complianceNotes?: string[];
  missingFieldsWarnings?: string[];
  modelUsed: string;
  usage?: {
    promptTokens: number;
    candidateTokens: number;
    totalTokens: number;
  };
}

export async function requestAiRefine(
  payload: {
    action: RefineAction;
    contentHtml: string;
    language: DocumentLanguage;
    docType?: DocumentType;
    documentId?: string;
    customInstruction?: string;
    confidentialAiApproved?: boolean;
  },
  options?: { signal?: AbortSignal }
): Promise<RefineApiResponse> {
  const res = await fetch('/api/ai/refine', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
    signal: options?.signal,
  });
  const data = (await res.json()) as RefineApiResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `AI refinement failed (${res.status})`);
  }
  return data;
}

export async function requestWorkflowTransition(
  documentId: string,
  payload: {
    toStatus: DocumentStatus;
    comment?: string;
    reviewerId?: string;
    reviewerName?: string;
    approverId?: string;
    approverName?: string;
    expectedVersion?: number;
    idempotencyKey?: string;
  }
): Promise<{
  documentId: string;
  fromStatus: DocumentStatus;
  toStatus: DocumentStatus;
  version: number;
  reviewerId: string;
  reviewerName: string;
  approverId: string;
  approverName: string;
}> {
  const res = await fetch(`/api/documents/${encodeURIComponent(documentId)}/transition`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    documentId: string;
    fromStatus: DocumentStatus;
    toStatus: DocumentStatus;
    version: number;
    reviewerId: string;
    reviewerName: string;
    approverId: string;
    approverName: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Workflow transition failed (${res.status})`);
  }
  return data;
}

export async function requestSignHash(payload: {
  documentId: string;
  consentConfirmed: true;
  expectedVersion?: number;
  idempotencyKey?: string;
}): Promise<{
  status: 'signed';
  snapshotId: string;
  signingKeyId: string;
  integrityProofType: IntegrityProofType;
  signatureHash: string;
  signedAt: string;
  signingConsentAt: string;
  qrVerifyToken: string;
  signerUid: string;
  signerName: string;
  version: number;
}> {
  const res = await fetch('/api/documents/sign-hash', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    status: 'signed';
    snapshotId: string;
    signingKeyId: string;
    integrityProofType: IntegrityProofType;
    signatureHash: string;
    signedAt: string;
    signingConsentAt: string;
    qrVerifyToken: string;
    signerUid: string;
    signerName: string;
    version: number;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Integrity signing failed (${res.status})`);
  }
  return data;
}

export async function requestRegisterDocument(payload: {
  documentId: string;
  issueImmediately?: boolean;
  rotateQrToken?: boolean;
  expectedVersion?: number;
  idempotencyKey?: string;
}): Promise<{
  status: 'registered' | 'issued';
  registryCode: string;
  qrVerifyToken: string;
  issuedSnapshotId: string;
  signingKeyId: string;
  issuedAt: string;
  version: number;
}> {
  const res = await fetch('/api/documents/register', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    status: 'registered' | 'issued';
    registryCode: string;
    qrVerifyToken: string;
    issuedSnapshotId: string;
    signingKeyId: string;
    issuedAt: string;
    version: number;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Document registration failed (${res.status})`);
  }
  return data;
}

export async function requestRevokeDocument(payload: {
  documentId: string;
  reason: string;
  expectedVersion?: number;
}): Promise<{
  status: 'revoked';
  revokedAt: string;
  revocationReason: string;
  version: number;
}> {
  const res = await fetch('/api/documents/revoke', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    status: 'revoked';
    revokedAt: string;
    revocationReason: string;
    version: number;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Document revocation failed (${res.status})`);
  }
  return data;
}

export async function requestDocumentSnapshot(documentId: string): Promise<{
  snapshot: ImmutableDocumentSnapshot;
  proofVerified: boolean;
  digestMatches: boolean;
  hmacValid: boolean;
}> {
  const res = await fetch(`/api/documents/${encodeURIComponent(documentId)}/snapshot`, {
    method: 'GET',
    headers: await authHeaders(),
  });
  const data = (await res.json()) as {
    snapshot: ImmutableDocumentSnapshot;
    proofVerified: boolean;
    digestMatches: boolean;
    hmacValid: boolean;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Failed to load immutable snapshot (${res.status})`);
  }
  return data;
}

export interface PublicVerifyResponse {
  valid: boolean;
  token?: string;
  docNumber?: string;
  registryCode?: string;
  issuingOrg?: string;
  department?: string;
  docType?: DocumentType;
  issueDate?: string;
  signedAt?: string;
  verificationStatus: VerificationStatus;
  revocationStatus?: 'active' | 'revoked';
  revokedAt?: string;
  revocationReason?: string;
  supersededByToken?: string;
  signingKeyId?: string;
  integrityProofType?: IntegrityProofType;
  isConfidential?: boolean;
  error?: string;
}

export async function requestVerifyToken(token: string): Promise<PublicVerifyResponse> {
  const res = await fetch(`/api/verify/${encodeURIComponent(token)}`);
  return (await res.json()) as PublicVerifyResponse;
}

export async function fetchAiConfig(): Promise<{
  activeModel: string;
  supportedModels: string[];
  usage?: {
    totalRequests: number;
    totalPromptTokens: number;
    totalCandidateTokens: number;
    totalTokens: number;
    lastUpdatedAt: string;
  };
}> {
  const res = await fetch('/api/config/ai', {
    method: 'GET',
    headers: await authHeaders(),
  });
  const data = (await res.json()) as {
    activeModel: string;
    supportedModels: string[];
    usage?: {
      totalRequests: number;
      totalPromptTokens: number;
      totalCandidateTokens: number;
      totalTokens: number;
      lastUpdatedAt: string;
    };
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load AI config');
  }
  return data;
}

export async function updateAiConfig(model: string): Promise<{
  activeModel: string;
  supportedModels: string[];
}> {
  const res = await fetch('/api/config/ai', {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify({ model }),
  });
  const data = (await res.json()) as { activeModel: string; supportedModels: string[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to update AI model');
  }
  return data;
}

// ---------------------------------------------------------------------------
// Server-Authoritative Admin APIs
// ---------------------------------------------------------------------------
export async function saveOrgSettingsApi(settings: Omit<OrgSettings, 'updatedAt' | 'updatedBy'>): Promise<void> {
  const res = await fetch('/api/admin/org-settings', {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify(settings),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to save organization settings');
}

export async function saveWorkflowConfigApi(
  cfg: Omit<WorkflowConfigRecord, 'updatedAt' | 'updatedBy'>
): Promise<void> {
  const res = await fetch('/api/admin/workflow-config', {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify(cfg),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to save workflow configuration');
}

export async function updateUserRoleApi(uid: string, role: UserRole, active = true): Promise<void> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(uid)}/role`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify({ role, active }),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to update user role');
}

export async function saveDepartmentApi(dept: Omit<DepartmentRecord, 'updatedAt'>): Promise<void> {
  const res = await fetch('/api/admin/departments', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(dept),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to save department');
}

export async function deleteDepartmentApi(deptId: string): Promise<void> {
  const res = await fetch(`/api/admin/departments/${encodeURIComponent(deptId)}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to delete department');
}

export async function listDivisionsApi(): Promise<DivisionRecord[]> {
  const res = await fetch('/api/admin/divisions', { headers: await authHeaders() });
  const data = (await res.json()) as { divisions?: DivisionRecord[]; error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to load divisions');
  return data.divisions || [];
}

export async function saveDivisionApi(div: Omit<DivisionRecord, 'updatedAt'>): Promise<void> {
  const res = await fetch('/api/admin/divisions', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(div),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to save division');
}

export async function deleteDivisionApi(divId: string): Promise<void> {
  const res = await fetch(`/api/admin/divisions/${encodeURIComponent(divId)}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to delete division');
}

export async function listPositionsApi(): Promise<PositionRecord[]> {
  const res = await fetch('/api/admin/positions', { headers: await authHeaders() });
  const data = (await res.json()) as { positions?: PositionRecord[]; error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to load positions');
  return data.positions || [];
}

export async function savePositionApi(pos: Omit<PositionRecord, 'updatedAt'>): Promise<void> {
  const res = await fetch('/api/admin/positions', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(pos),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to save position');
}

export async function deletePositionApi(posId: string): Promise<void> {
  const res = await fetch(`/api/admin/positions/${encodeURIComponent(posId)}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to delete position');
}

export async function listEmployeesApi(): Promise<EmployeeDirectoryRecord[]> {
  const res = await fetch('/api/admin/employees', { headers: await authHeaders() });
  const data = (await res.json()) as { employees?: EmployeeDirectoryRecord[]; error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to load employee directory');
  return data.employees || [];
}

export async function importEmployeesApi(
  employees: Array<Omit<EmployeeDirectoryRecord, 'id' | 'updatedAt' | 'updatedBy'>>
): Promise<{ importedCount: number }> {
  const res = await fetch('/api/admin/employees/import', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ employees }),
  });
  const data = (await res.json()) as { importedCount: number; error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to import employees');
  return data;
}

export async function saveStampApi(stamp: Omit<DigitalStampRecord, 'updatedAt' | 'updatedBy'>): Promise<void> {
  const res = await fetch('/api/admin/stamps', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(stamp),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to save digital stamp');
}

export async function deleteStampApi(stampId: string): Promise<void> {
  const res = await fetch(`/api/admin/stamps/${encodeURIComponent(stampId)}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to delete stamp');
}

export async function listAdminAuditLogsApi(): Promise<
  Array<{
    id: string;
    action: string;
    targetPath: string;
    actorUid: string;
    actorName: string;
    summary: string;
    createdAt?: string;
  }>
> {
  const res = await fetch('/api/admin/audit-logs', { headers: await authHeaders() });
  const data = (await res.json()) as {
    logs?: Array<{
      id: string;
      action: string;
      targetPath: string;
      actorUid: string;
      actorName: string;
      summary: string;
      createdAt?: string;
    }>;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || 'Failed to load admin audit logs');
  return data.logs || [];
}
