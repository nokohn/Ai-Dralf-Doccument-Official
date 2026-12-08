import crypto from 'crypto';

const DEV_EPHEMERAL_FALLBACK = crypto.randomBytes(32).toString('hex');
let devWarningLogged = false;

export interface SigningKeyRegistry {
  activeKeyId: string;
  keys: Record<string, string>;
}

/**
 * Deterministic canonical JSON serialization with lexicographically sorted object keys.
 * Eliminates delimiter-injection vulnerabilities present in naive string concatenation.
 */
export function canonicalSerialize(value: unknown): string {
  if (value === null || value === undefined) {
    return 'null';
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalSerialize(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalSerialize(v)}`).join(',')}}`;
  }
  return JSON.stringify(String(value));
}

/**
 * Resolves the HMAC signing key registry supporting zero-downtime key rotation via:
 * - DOCUMENT_SIGNING_KEYS: JSON map of { "<keyId>": "<secret >= 32 chars>" }
 * - DOCUMENT_SIGNING_ACTIVE_KEY_ID: active key identifier
 * - DOCUMENT_SIGNING_SECRET: legacy single-secret fallback
 */
export function getSigningKeyRegistry(env: NodeJS.ProcessEnv = process.env): SigningKeyRegistry {
  const keys: Record<string, string> = {};
  const rawKeysJson = (env.DOCUMENT_SIGNING_KEYS || '').trim();
  if (rawKeysJson) {
    try {
      const parsed = JSON.parse(rawKeysJson) as Record<string, unknown>;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v.trim().length >= 32) {
          keys[k.trim()] = v.trim();
        } else if (env.NODE_ENV === 'production') {
          throw new Error(`Signing key "${k}" in DOCUMENT_SIGNING_KEYS must be at least 32 characters in production.`);
        }
      }
    } catch (err) {
      if (env.NODE_ENV === 'production') {
        throw err instanceof Error ? err : new Error('Invalid DOCUMENT_SIGNING_KEYS JSON configuration.');
      }
    }
  }

  const singleSecret = (env.DOCUMENT_SIGNING_SECRET || '').trim();
  const configuredActiveId = (env.DOCUMENT_SIGNING_ACTIVE_KEY_ID || '').trim();

  if (singleSecret.length >= 32) {
    const fallbackId = configuredActiveId && !keys[configuredActiveId] ? configuredActiveId : 'default';
    if (!keys[fallbackId]) {
      keys[fallbackId] = singleSecret;
    }
  }

  let activeKeyId = configuredActiveId;
  if (!activeKeyId || !keys[activeKeyId]) {
    const keyIds = Object.keys(keys);
    if (keyIds.length > 0) {
      activeKeyId = keyIds[0];
    }
  }

  if (!activeKeyId || !keys[activeKeyId]) {
    if (env.NODE_ENV === 'production') {
      throw new Error(
        'DOCUMENT_SIGNING_SECRET or DOCUMENT_SIGNING_KEYS (min 32 chars) must be configured in production.'
      );
    }
    if (!devWarningLogged) {
      devWarningLogged = true;
      console.warn(
        '[security] DOCUMENT_SIGNING_SECRET not set in development; using session-only ephemeral key "dev-ephemeral". Set DOCUMENT_SIGNING_SECRET for persistent verification across restarts.'
      );
    }
    return {
      activeKeyId: 'dev-ephemeral',
      keys: { 'dev-ephemeral': DEV_EPHEMERAL_FALLBACK },
    };
  }

  return { activeKeyId, keys };
}

export function getDocumentSigningSecret(env: NodeJS.ProcessEnv = process.env): string {
  const registry = getSigningKeyRegistry(env);
  return registry.keys[registry.activeKeyId];
}

export function getSigningKeyById(keyId?: string, env: NodeJS.ProcessEnv = process.env): { keyId: string; secret: string } | null {
  const registry = getSigningKeyRegistry(env);
  if (keyId && registry.keys[keyId]) {
    return { keyId, secret: registry.keys[keyId] };
  }
  if (!keyId || keyId === 'default') {
    return { keyId: registry.activeKeyId, secret: registry.keys[registry.activeKeyId] };
  }
  return null;
}

export interface SnapshotContentFields {
  snapshotId: string;
  documentId: string;
  docNumber: string;
  registryCode?: string;
  title: string;
  docType?: string;
  department?: string;
  recipient?: string;
  references?: string;
  contentHtml: string;
  version: number;
}

export function buildCanonicalIntegrityPayload(params: SnapshotContentFields): string {
  return canonicalSerialize({
    snapshotId: params.snapshotId,
    documentId: params.documentId,
    docNumber: params.docNumber,
    registryCode: params.registryCode || '',
    title: params.title,
    docType: params.docType || '',
    department: params.department || '',
    recipient: params.recipient || '',
    references: params.references || '',
    contentHtml: params.contentHtml,
    version: Number(params.version),
  });
}

export function computeHmacIntegrityProof(params: SnapshotContentFields & {
  signerUid: string;
  signedAt: string;
  signingKeyId?: string;
  secret?: string;
}): {
  integrityProofType: 'HMAC-SHA256-INTEGRITY-PROOF';
  signingKeyId: string;
  contentDigest: string;
  signatureHash: string;
} {
  let signingKeyId = params.signingKeyId || '';
  let secret = params.secret || '';
  if (!secret) {
    const registry = getSigningKeyRegistry();
    signingKeyId = signingKeyId && registry.keys[signingKeyId] ? signingKeyId : registry.activeKeyId;
    secret = registry.keys[signingKeyId];
  } else if (!signingKeyId) {
    signingKeyId = 'custom';
  }

  const canonical = buildCanonicalIntegrityPayload(params);
  const contentDigest = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
  const envelope = canonicalSerialize({
    contentDigest,
    documentId: params.documentId,
    snapshotId: params.snapshotId,
    signerUid: params.signerUid,
    signedAt: params.signedAt,
    signingKeyId,
  });
  const signatureHex = crypto.createHmac('sha256', secret).update(envelope, 'utf8').digest('hex');

  return {
    integrityProofType: 'HMAC-SHA256-INTEGRITY-PROOF',
    signingKeyId,
    contentDigest,
    signatureHash: `HMAC-SHA256:${signatureHex}`,
  };
}

export function constantTimeCompareHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyHmacIntegrityProof(params: {
  snapshotId: string;
  documentId: string;
  contentDigest: string;
  signatureHash: string;
  signerUid: string;
  signedAt: string;
  signingKeyId?: string;
  secret?: string;
}): { valid: boolean; reason?: string } {
  if (!params.contentDigest || !params.signatureHash || !params.signerUid || !params.signedAt) {
    return { valid: false, reason: 'Missing cryptographic proof fields' };
  }

  let secret = params.secret;
  let signingKeyId = params.signingKeyId || 'default';
  if (!secret) {
    const found = getSigningKeyById(params.signingKeyId);
    if (!found) {
      return { valid: false, reason: `Unknown signing key id: ${params.signingKeyId}` };
    }
    secret = found.secret;
    signingKeyId = found.keyId;
  }

  const envelope = canonicalSerialize({
    contentDigest: params.contentDigest,
    documentId: params.documentId,
    snapshotId: params.snapshotId,
    signerUid: params.signerUid,
    signedAt: params.signedAt,
    signingKeyId,
  });
  const expectedHex = crypto.createHmac('sha256', secret).update(envelope, 'utf8').digest('hex');
  const expectedSignature = `HMAC-SHA256:${expectedHex}`;

  const matched = constantTimeCompareHex(expectedSignature, params.signatureHash);
  return matched ? { valid: true } : { valid: false, reason: 'HMAC signature mismatch' };
}

export function formatRegistryNumber(params: {
  pattern?: string;
  prefix: string;
  deptCode: string;
  fiscalYear: string;
  seq: number;
  padWidth?: number;
}): string {
  const padWidth = Math.min(8, Math.max(3, params.padWidth || 4));
  const seqStr = String(Math.max(1, Math.floor(params.seq))).padStart(padWidth, '0');
  const cleanPrefix = (params.prefix || 'LHSE').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'LHSE';
  const cleanDept = (params.deptCode || 'GEN').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'GEN';
  const cleanYear = (params.fiscalYear || String(new Date().getFullYear())).replace(/[^0-9]/g, '').slice(0, 8) || String(new Date().getFullYear());

  const template = (params.pattern || '{PREFIX}-{DEPT}-{YEAR}-{SEQ}').trim() || '{PREFIX}-{DEPT}-{YEAR}-{SEQ}';
  const formatted = template
    .replace(/\{PREFIX\}/gi, cleanPrefix)
    .replace(/\{DEPT\}/gi, cleanDept)
    .replace(/\{YEAR\}/gi, cleanYear)
    .replace(/\{SEQ\}/gi, seqStr)
    .replace(/[^a-zA-Z0-9/_-]/g, '-');

  return formatted.slice(0, 64);
}

export function hashIdempotencyKey(scope: string, actorUid: string, rawKey: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`${scope}:${actorUid}:${rawKey.trim()}`, 'utf8')
    .digest('hex')
    .slice(0, 32);
  return `idem_${digest}`;
}

export function generateVerificationToken(): string {
  return `LHSE_${crypto.randomBytes(18).toString('base64url')}`;
}

export function isValidVerificationTokenFormat(token: string): boolean {
  return /^[a-zA-Z0-9_-]{12,128}$/.test(token);
}

export function formatTimestampVientiane(date = new Date()): string {
  return date.toLocaleString('en-GB', {
    timeZone: 'Asia/Vientiane',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, RateBucket>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number
  ) {}

  check(key: string): { allowed: boolean; remaining: number; retryAfterSec: number } {
    const now = Date.now();
    const existing = this.buckets.get(key);
    if (!existing || now >= existing.resetAt) {
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return {
        allowed: true,
        remaining: Math.max(0, this.maxRequests - 1),
        retryAfterSec: Math.ceil(this.windowMs / 1000),
      };
    }

    if (existing.count >= this.maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - existing.count),
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
}

export function sanitizeUntrustedReferenceText(text: string | undefined, maxLen = 6000): string {
  if (!text) return '';
  return text
    .replace(/<\/?untrusted_reference>/gi, '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .slice(0, maxLen)
    .trim();
}
