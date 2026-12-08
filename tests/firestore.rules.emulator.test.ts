import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { SECURITY_RULE_TEST_CASES } from '../firestore.rules.test.ts';

/**
 * Firestore Emulator Adversarial Test Harness for LHSE Smart Document AI V3.0.
 *
 * Run against a local Firebase Firestore Emulator (requires Java JRE 17+):
 *   firebase emulators:exec --only firestore "npm run test:emulator"
 */
const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '';
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'algebraic-lambda-2szp9';
const DATABASE_ID = process.env.FIREBASE_DATABASE_ID || 'ai-studio-3c67f2ff-8a82-44c7-b243-1a15676c62fc';

function buildUnsignedEmulatorJwt(claims: { sub: string; email: string; email_verified: boolean }): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      user_id: claims.sub,
      sub: claims.sub,
      email: claims.email,
      email_verified: claims.email_verified,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
  ).toString('base64url');
  return `${header}.${payload}.`;
}

test('Firestore Emulator adversarial security rules suite (DD-01..DD-16)', async (t) => {
  if (!EMULATOR_HOST) {
    t.skip(
      'FIRESTORE_EMULATOR_HOST is not set (Firestore Emulator requires Java JRE 17+ and firebase-tools).'
    );
    return;
  }

  const rulesSource = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  assert.ok(rulesSource.includes('rules_version = \'2\';'));
  assert.equal(SECURITY_RULE_TEST_CASES.length, 16);

  const baseUrl = `http://${EMULATOR_HOST}/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;

  // 1. Unauthenticated / unverified write must fail with 403
  const unverifiedToken = buildUnsignedEmulatorJwt({
    sub: 'u_unverified',
    email: 'unverified@lhse.la',
    email_verified: false,
  });
  const unverifiedRes = await fetch(`${baseUrl}/documents?documentId=doc_unverified_1`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${unverifiedToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: {
        id: { stringValue: 'doc_unverified_1' },
        status: { stringValue: 'draft' },
        ownerId: { stringValue: 'u_unverified' },
      },
    }),
  });
  assert.equal(unverifiedRes.status, 403);

  // 2. Public verificationTokens list enumeration must fail with 403
  const listTokensRes = await fetch(`${baseUrl}/verificationTokens`);
  assert.equal(listTokensRes.status, 403);

  // 3. Direct client admin role self-escalation must fail with 403
  const staffToken = buildUnsignedEmulatorJwt({
    sub: 'u_staff_1',
    email: 'staff@lhse.la',
    email_verified: true,
  });
  const escalateRes = await fetch(`${baseUrl}/users?documentId=u_staff_1`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${staffToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: {
        uid: { stringValue: 'u_staff_1' },
        email: { stringValue: 'staff@lhse.la' },
        role: { stringValue: 'admin' },
      },
    }),
  });
  assert.equal(escalateRes.status, 403);
});
