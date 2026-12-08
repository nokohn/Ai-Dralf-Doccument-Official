import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import { getFirestoreDocRest } from './firestoreRest.ts';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      idToken?: string;
    }
  }
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache | null = null;

export function getBootstrapAdminEmails(env: NodeJS.ProcessEnv = process.env): string[] {
  return (env.BOOTSTRAP_ADMIN_EMAILS || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export function isBootstrapAdminEmail(email: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!email) return false;
  return getBootstrapAdminEmails(env).includes(email.trim().toLowerCase());
}

function getFirebaseProjectId(): string {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { projectId?: string };
      if (parsed.projectId) {
        return parsed.projectId;
      }
    }
  } catch {
    // Fallback to env var if config file is unavailable
  }
  return process.env.FIREBASE_PROJECT_ID || 'algebraic-lambda-2szp9';
}

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && now < certCache.expiresAt) {
    return certCache.certs;
  }

  const response = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(8000) }
  );
  if (!response.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${response.status})`);
  }

  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;

  certCache = {
    certs,
    expiresAt: now + Math.min(ttlMs, 6 * 3600 * 1000),
  };
  return certs;
}

function decodeBase64Url(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLength), 'base64');
}

export async function verifyFirebaseIdToken(idToken: string): Promise<AuthenticatedUser> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed bearer token');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf-8')) as {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm or missing key id');
  }

  const projectId = getFirebaseProjectId();
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const nowSec = Math.floor(Date.now() / 1000);

  if (payload.aud !== projectId || payload.iss !== expectedIssuer) {
    throw new Error('Token audience or issuer mismatch');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Invalid token subject');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (payload.iat && payload.iat > nowSec + 300) {
    throw new Error('Token issued in the future');
  }

  const certs = await getGooglePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown signing key id');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = decodeBase64Url(signatureB64);
  const valid = verifier.verify(cert, signature);
  if (!valid) {
    throw new Error('Invalid token signature');
  }

  return {
    uid: payload.sub,
    email: payload.email || '',
    emailVerified: Boolean(payload.email_verified),
    name: payload.name,
  };
}

export async function resolveUserRole(
  uid: string,
  email: string,
  idToken: string
): Promise<'staff' | 'reviewer' | 'executive' | 'admin'> {
  const [adminDoc, userDoc] = await Promise.all([
    getFirestoreDocRest<{ role?: string }>(`admins/${uid}`, idToken).catch(() => null),
    getFirestoreDocRest<{ role?: string; active?: boolean }>(`users/${uid}`, idToken).catch(() => null),
  ]);

  if (userDoc?.data?.active === false) {
    const err = new Error('User account is suspended by LHSE administrator.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }

  if (adminDoc) {
    return 'admin';
  }

  const role = userDoc?.data?.role;
  if (role === 'admin' || role === 'executive' || role === 'reviewer' || role === 'staff') {
    return role;
  }

  if (isBootstrapAdminEmail(email)) {
    return 'admin';
  }

  return 'staff';
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Empty Bearer token.' });
    return;
  }

  try {
    const user = await verifyFirebaseIdToken(token);
    if (!user.emailVerified) {
      res.status(403).json({ error: 'Verified organizational email is required.' });
      return;
    }
    req.user = user;
    req.idToken = token;
    next();
  } catch (error) {
    res.status(401).json({
      error: error instanceof Error ? error.message : 'Invalid authentication token',
    });
  }
}

export async function requireAdminRole(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!req.user || !req.idToken) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  try {
    const role = await resolveUserRole(req.user.uid, req.user.email, req.idToken);
    if (role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges required' });
      return;
    }
    next();
  } catch (error) {
    res.status(403).json({
      error: error instanceof Error ? error.message : 'Unable to verify administrator privileges',
    });
  }
}
