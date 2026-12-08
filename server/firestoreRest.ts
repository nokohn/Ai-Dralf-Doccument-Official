import fs from 'fs';
import path from 'path';

export interface FirestoreConfigInfo {
  projectId: string;
  databaseId: string;
}

let cachedConfig: FirestoreConfigInfo | null = null;

export function getFirestoreConfigInfo(): FirestoreConfigInfo {
  if (cachedConfig) return cachedConfig;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      cachedConfig = {
        projectId: parsed.projectId || process.env.FIREBASE_PROJECT_ID || 'algebraic-lambda-2szp9',
        databaseId: parsed.firestoreDatabaseId || '(default)',
      };
      return cachedConfig;
    }
  } catch {
    // fallback below
  }
  cachedConfig = {
    projectId: process.env.FIREBASE_PROJECT_ID || 'algebraic-lambda-2szp9',
    databaseId: process.env.FIRESTORE_DATABASE_ID || '(default)',
  };
  return cachedConfig;
}

function getBaseUrl(): string {
  const { projectId, databaseId } = getFirestoreConfigInfo();
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents`;
}

export function getDocumentResourceName(docPath: string): string {
  const { projectId, databaseId } = getFirestoreConfigInfo();
  const clean = docPath.replace(/^\/+/, '');
  return `projects/${projectId}/databases/${databaseId}/documents/${clean}`;
}

export type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

export function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) return (val.arrayValue.values || []).map((v) => decodeFirestoreValue(v));
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export function encodeFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (val instanceof Date) return { timestampValue: val.toISOString() };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => encodeFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function encodeFirestoreFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = encodeFirestoreValue(v);
    }
  }
  return fields;
}

export interface RestDocumentResult<T = Record<string, unknown>> {
  data: T;
  updateTime: string;
  createTime: string;
}

export async function getFirestoreDocRest<T = Record<string, unknown>>(
  docPath: string,
  idToken?: string
): Promise<RestDocumentResult<T> | null> {
  const url = `${getBaseUrl()}/${docPath.replace(/^\/+/, '')}`;
  const headers: Record<string, string> = {};
  if (idToken) headers.Authorization = `Bearer ${idToken}`;

  const res = await fetch(url, { method: 'GET', headers, signal: AbortSignal.timeout(10000) });
  if (res.status === 404) return null;
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore GET ${docPath} failed (${res.status}): ${errText}`);
  }
  const json = (await res.json()) as {
    fields?: Record<string, FirestoreValue>;
    updateTime?: string;
    createTime?: string;
  };
  const decoded: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(json.fields || {})) {
    decoded[k] = decodeFirestoreValue(v);
  }
  return {
    data: decoded as T,
    updateTime: json.updateTime || '',
    createTime: json.createTime || '',
  };
}

export async function listFirestoreCollectionRest<T = Record<string, unknown>>(
  collectionPath: string,
  idToken: string,
  pageSize = 50
): Promise<RestDocumentResult<T>[]> {
  const url = `${getBaseUrl()}/${collectionPath.replace(/^\/+/, '')}?pageSize=${Math.min(200, Math.max(1, pageSize))}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${idToken}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore LIST ${collectionPath} failed (${res.status}): ${errText}`);
  }
  const json = (await res.json()) as {
    documents?: Array<{
      fields?: Record<string, FirestoreValue>;
      updateTime?: string;
      createTime?: string;
    }>;
  };
  return (json.documents || []).map((docItem) => {
    const decoded: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(docItem.fields || {})) {
      decoded[k] = decodeFirestoreValue(v);
    }
    return {
      data: decoded as T,
      updateTime: docItem.updateTime || '',
      createTime: docItem.createTime || '',
    };
  });
}

export interface CommitWriteItem {
  docPath: string;
  fields?: Record<string, unknown>;
  deleteDoc?: boolean;
  updateMaskFields?: string[];
  serverTimestampFields?: string[];
  precondition?: {
    exists?: boolean;
    updateTime?: string;
  };
}

export async function commitFirestoreWritesRest(
  items: CommitWriteItem[],
  idToken: string
): Promise<{ ok: boolean; status: number; errorText?: string }> {
  const { projectId, databaseId } = getFirestoreConfigInfo();
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents:commit`;

  const writes = items.map((item) => {
    const name = getDocumentResourceName(item.docPath);
    if (item.deleteDoc) {
      const write: Record<string, unknown> = { delete: name };
      if (item.precondition) write.currentDocument = item.precondition;
      return write;
    }
    const write: Record<string, unknown> = {
      update: {
        name,
        fields: encodeFirestoreFields(item.fields || {}),
      },
    };
    if (item.updateMaskFields && item.updateMaskFields.length > 0) {
      write.updateMask = { fieldPaths: item.updateMaskFields };
    }
    if (item.precondition) {
      write.currentDocument = item.precondition;
    }
    if (item.serverTimestampFields && item.serverTimestampFields.length > 0) {
      write.updateTransforms = item.serverTimestampFields.map((fieldPath) => ({
        fieldPath,
        setToServerValue: 'REQUEST_TIME',
      }));
    }
    return write;
  });

  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ writes }),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    const errText = await res.text();
    return { ok: false, status: res.status, errorText: errText };
  }
  return { ok: true, status: res.status };
}
