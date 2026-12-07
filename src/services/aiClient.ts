import { auth } from '../lib/firebase';
import type {
  DocumentLanguage,
  DocumentPriority,
  DocumentType,
  IntegrityProofType,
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
}

export async function requestAiDraft(payload: DraftApiRequest): Promise<DraftApiResponse> {
  const res = await fetch('/api/ai/draft', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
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
}

export async function requestAiRefine(payload: {
  action: RefineAction;
  contentHtml: string;
  language: DocumentLanguage;
  docType?: DocumentType;
  documentId?: string;
  confidentialAiApproved?: boolean;
}): Promise<RefineApiResponse> {
  const res = await fetch('/api/ai/refine', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as RefineApiResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `AI refinement failed (${res.status})`);
  }
  return data;
}

export async function requestSignHash(payload: {
  documentId: string;
  consentConfirmed: true;
  expectedVersion?: number;
}): Promise<{
  status: 'signed';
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
  expectedVersion?: number;
}): Promise<{
  status: 'registered' | 'issued';
  registryCode: string;
  qrVerifyToken: string;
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
  verificationStatus: 'valid' | 'revoked' | 'pending' | 'not_found';
  revocationStatus?: 'active' | 'revoked';
  revokedAt?: string;
  revocationReason?: string;
  integrityProofType?: IntegrityProofType;
  isConfidential?: boolean;
  error?: string;
}

export async function requestVerifyToken(token: string): Promise<PublicVerifyResponse> {
  const res = await fetch(`/api/verify/${encodeURIComponent(token)}`);
  return (await res.json()) as PublicVerifyResponse;
}

export async function fetchAiConfig(): Promise<{ activeModel: string; supportedModels: string[] }> {
  const res = await fetch('/api/config/ai', {
    method: 'GET',
    headers: await authHeaders(),
  });
  const data = (await res.json()) as { activeModel: string; supportedModels: string[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load AI config');
  }
  return data;
}

export async function updateAiConfig(model: string): Promise<{ activeModel: string; supportedModels: string[] }> {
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
