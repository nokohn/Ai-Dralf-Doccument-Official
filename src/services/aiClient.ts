import { auth } from '../lib/firebase';
import type { DocumentLanguage, DocumentType } from '../types/document';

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
  tone: 'formal' | 'executive' | 'urgent';
  modelOverride?: string;
}

export interface DraftApiResponse {
  title: string;
  titleEn: string;
  contentHtml: string;
  summary: string;
  suggestedTags: string[];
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
  | 'shorten'
  | 'expand'
  | 'translate_en'
  | 'translate_lo'
  | 'summarize'
  | 'compliance_check';

export interface RefineApiResponse {
  contentHtml: string;
  summary?: string;
  complianceNotes?: string[];
  modelUsed: string;
}

export async function requestAiRefine(payload: {
  action: RefineAction;
  contentHtml: string;
  language: DocumentLanguage;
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
  docNumber: string;
  title: string;
  contentHtml: string;
}): Promise<{ signatureHash: string; signedAt: string; qrVerifyToken: string }> {
  const res = await fetch('/api/documents/sign-hash', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    signatureHash: string;
    signedAt: string;
    qrVerifyToken: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Digital signature hashing failed (${res.status})`);
  }
  return data;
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
