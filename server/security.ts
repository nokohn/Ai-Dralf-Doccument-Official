import crypto from 'crypto';

const DEV_EPHEMERAL_FALLBACK = crypto.randomBytes(32).toString('hex');
let devWarningLogged = false;

export function getDocumentSigningSecret(env: NodeJS.ProcessEnv = process.env): string {
  const configured = (env.DOCUMENT_SIGNING_SECRET || '').trim();
  if (configured.length >= 32) {
    return configured;
  }
  if (env.NODE_ENV === 'production') {
    throw new Error(
      'DOCUMENT_SIGNING_SECRET must be configured with at least 32 characters in production.'
    );
  }
  if (!devWarningLogged) {
    devWarningLogged = true;
    console.warn(
      '[security] DOCUMENT_SIGNING_SECRET not set in development; using session-only ephemeral key. Set DOCUMENT_SIGNING_SECRET for persistent verification across restarts.'
    );
  }
  return DEV_EPHEMERAL_FALLBACK;
}

export function buildCanonicalIntegrityPayload(params: {
  documentId: string;
  docNumber: string;
  title: string;
  contentHtml: string;
  version: number;
}): string {
  return [
    params.documentId,
    params.docNumber,
    params.title,
    String(params.version),
    params.contentHtml,
  ].join('|');
}

export function computeHmacIntegrityProof(params: {
  documentId: string;
  docNumber: string;
  title: string;
  contentHtml: string;
  version: number;
  signerUid: string;
  signedAt: string;
  secret?: string;
}): {
  integrityProofType: 'HMAC-SHA256-INTEGRITY-PROOF';
  contentDigest: string;
  signatureHash: string;
} {
  const secret = params.secret || getDocumentSigningSecret();
  const canonical = buildCanonicalIntegrityPayload(params);
  const contentDigest = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
  const signatureHash = crypto
    .createHmac('sha256', secret)
    .update(`${contentDigest}|${params.signerUid}|${params.signedAt}`, 'utf8')
    .digest('hex');

  return {
    integrityProofType: 'HMAC-SHA256-INTEGRITY-PROOF',
    contentDigest,
    signatureHash: `HMAC-SHA256:${signatureHash}`,
  };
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
