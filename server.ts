import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { z } from 'zod';
import { DOCUMENT_TYPE_IDS } from './src/config/documentTypes.ts';
import { canExecuteTransition, type DocumentStatus } from './src/config/workflowMatrix.ts';
import { requireAdminRole, requireAuth, resolveUserRole } from './server/authMiddleware.ts';
import {
  type CommitWriteItem,
  commitFirestoreWritesRest,
  getFirestoreDocRest,
} from './server/firestoreRest.ts';
import {
  ALLOWED_GEMINI_MODELS,
  generateOfficialDraft,
  getConfiguredModel,
  refineOfficialDocument,
  setConfiguredModel,
} from './server/geminiService.ts';
import {
  computeHmacIntegrityProof,
  formatTimestampVientiane,
  generateVerificationToken,
  getDocumentSigningSecret,
  isValidVerificationTokenFormat,
  SlidingWindowRateLimiter,
} from './server/security.ts';

const PORT = Number(process.env.PORT || 3000);
const AI_RATE_LIMIT_MAX = Math.max(5, Number(process.env.AI_RATE_LIMIT_MAX || 30));
const aiRateLimiter = new SlidingWindowRateLimiter(AI_RATE_LIMIT_MAX, 15 * 60 * 1000);
const verifyRateLimiter = new SlidingWindowRateLimiter(60, 5 * 60 * 1000);

// Validate production signing secret eagerly at startup
getDocumentSigningSecret();

const validIdRegex = /^[a-zA-Z0-9_-]{1,128}$/;

const draftSchema = z.object({
  docType: z.enum(DOCUMENT_TYPE_IDS),
  language: z.enum(['lo', 'en', 'bilingual']),
  department: z.string().min(1).max(120),
  recipient: z.string().max(250).default(''),
  subject: z.string().min(2).max(300),
  keyPoints: z.string().min(5).max(8000),
  references: z.string().max(2000).optional(),
  referenceDocumentText: z.string().max(8000).optional(),
  templateStructureHtml: z.string().max(15000).optional(),
  priority: z.enum(['normal', 'urgent', 'confidential']).default('normal'),
  confidentialAiApproved: z.boolean().optional(),
  tone: z.enum(['formal', 'executive', 'urgent']).default('formal'),
  modelOverride: z.string().max(64).optional(),
});

const refineSchema = z.object({
  action: z.enum([
    'polish_formal',
    'fix_spelling_lao',
    'shorten',
    'expand',
    'translate_en',
    'translate_lo',
    'bilingual_parallel',
    'summarize',
    'compliance_check',
  ]),
  contentHtml: z.string().min(1).max(120000),
  language: z.enum(['lo', 'en', 'bilingual']).default('lo'),
  docType: z.enum(DOCUMENT_TYPE_IDS).optional(),
  documentId: z.string().regex(validIdRegex).optional(),
  confidentialAiApproved: z.boolean().optional(),
});

const signHashSchema = z.object({
  documentId: z.string().regex(validIdRegex, 'Invalid document ID format'),
  consentConfirmed: z.literal(true, {
    error: 'Explicit executive signing consent confirmation is required.',
  }),
  expectedVersion: z.number().int().min(1).optional(),
});

const registerSchema = z.object({
  documentId: z.string().regex(validIdRegex, 'Invalid document ID format'),
  issueImmediately: z.boolean().default(false),
  expectedVersion: z.number().int().min(1).optional(),
});

const revokeSchema = z.object({
  documentId: z.string().regex(validIdRegex, 'Invalid document ID format'),
  reason: z.string().min(5).max(1000),
  expectedVersion: z.number().int().min(1).optional(),
});

const aiConfigSchema = z.object({
  model: z.enum(ALLOWED_GEMINI_MODELS),
});

interface StoredDocument {
  id: string;
  docNumber: string;
  title: string;
  docType: string;
  department: string;
  departmentId?: string;
  contentHtml: string;
  status: DocumentStatus;
  priority: 'normal' | 'urgent' | 'confidential';
  ownerId: string;
  reviewerId: string;
  approverId: string;
  qrVerifyToken: string;
  registryCode: string;
  signedAt: string;
  signatureHash: string;
  version?: number;
}

function getDepartmentCode(department: string, departmentId?: string): string {
  if (departmentId && /^[A-Za-z0-9]{2,8}$/.test(departmentId)) {
    return departmentId.toUpperCase();
  }
  const lower = department.toLowerCase();
  if (lower.includes('ບໍລິຫານ') || lower.includes('admin')) return 'EXEC';
  if (lower.includes('ລົງທຶນ') || lower.includes('invest')) return 'INV';
  if (lower.includes('ກົດໝາຍ') || lower.includes('legal')) return 'LEG';
  if (lower.includes('ເຕັກນິກ') || lower.includes('tech')) return 'TEC';
  if (lower.includes('ກວດກາ') || lower.includes('audit')) return 'AUD';
  if (lower.includes('ໄອທີ') || lower.includes('ເຕັກໂນໂລຊີ') || lower.includes('information')) return 'IT';
  return 'GEN';
}

async function assertConfidentialAiAuthorized(
  priority: string,
  explicitApproval: boolean | undefined,
  idToken: string
): Promise<void> {
  if (priority !== 'confidential') return;
  if (!explicitApproval) {
    const err = new Error('Confidential documents require explicit user and organizational authorization before invoking Gemini AI.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
  const settings = await getFirestoreDocRest<{ allowConfidentialAi?: boolean }>('orgSettings/default', idToken);
  if (settings && settings.data.allowConfidentialAi === false) {
    const err = new Error('Organization policy disables external Gemini AI processing for confidential documents.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      version: '2.0.0',
      organization: 'Lao Holding State Enterprise (LHSE)',
      timezone: 'Asia/Vientiane',
      aiModel: getConfiguredModel(),
      signingSecretConfigured: Boolean(process.env.DOCUMENT_SIGNING_SECRET && process.env.DOCUMENT_SIGNING_SECRET.length >= 32),
    });
  });

  app.get('/api/config/ai', requireAuth, (_req: Request, res: Response) => {
    res.json({
      activeModel: getConfiguredModel(),
      supportedModels: ALLOWED_GEMINI_MODELS,
    });
  });

  app.patch('/api/config/ai', requireAuth, requireAdminRole, (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = aiConfigSchema.parse(req.body);
      const updated = setConfiguredModel(parsed.model);
      res.json({ activeModel: updated, supportedModels: ALLOWED_GEMINI_MODELS });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/ai/draft', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rate = aiRateLimiter.check(`ai:${req.user!.uid}`);
      if (!rate.allowed) {
        res.status(429).json({
          error: `AI rate limit exceeded. Please retry in ${rate.retryAfterSec} seconds.`,
        });
        return;
      }

      const input = draftSchema.parse(req.body);
      await assertConfidentialAiAuthorized(input.priority, input.confidentialAiApproved, req.idToken!);

      const result = await generateOfficialDraft({
        docType: input.docType,
        language: input.language,
        department: input.department,
        recipient: input.recipient,
        subject: input.subject,
        keyPoints: input.keyPoints,
        references: input.references,
        referenceDocumentText: input.referenceDocumentText,
        templateStructureHtml: input.templateStructureHtml,
        tone: input.tone,
        modelOverride: input.modelOverride,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/ai/refine', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rate = aiRateLimiter.check(`ai:${req.user!.uid}`);
      if (!rate.allowed) {
        res.status(429).json({
          error: `AI rate limit exceeded. Please retry in ${rate.retryAfterSec} seconds.`,
        });
        return;
      }

      const input = refineSchema.parse(req.body);
      if (input.documentId) {
        const docSnap = await getFirestoreDocRest<StoredDocument>(`documents/${input.documentId}`, req.idToken);
        if (!docSnap) {
          res.status(404).json({ error: 'Document not found' });
          return;
        }
        await assertConfidentialAiAuthorized(docSnap.data.priority, input.confidentialAiApproved, req.idToken!);
      }

      const result = await refineOfficialDocument({
        action: input.action,
        contentHtml: input.contentHtml,
        language: input.language,
        docType: input.docType,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  /**
   * Hardened Integrity Proof Signing Endpoint:
   * - Verifies Firebase token & loads trusted user profile + document from Firestore
   * - Verifies role & assigned signing authority & workflow state
   * - Verifies optimistic version & explicit executive consent
   * - Computes HMAC-SHA256 integrity proof strictly from trusted stored content
   * - Atomically updates document, appends immutable audit log, creates public verification token
   */
  app.post('/api/documents/sign-hash', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = signHashSchema.parse(req.body);
      const actorUid = req.user!.uid;
      const idToken = req.idToken!;

      const [actorRole, userSnap, docSnap] = await Promise.all([
        resolveUserRole(actorUid, req.user!.email, idToken),
        getFirestoreDocRest<{ displayName?: string }>(`users/${actorUid}`, idToken),
        getFirestoreDocRest<StoredDocument>(`documents/${input.documentId}`, idToken),
      ]);

      if (!docSnap) {
        res.status(404).json({ error: 'Document not found in trusted Firestore store.' });
        return;
      }

      const docData = docSnap.data;
      const currentVersion = Number(docData.version || 1);
      if (input.expectedVersion !== undefined && input.expectedVersion !== currentVersion) {
        res.status(409).json({
          error: `Document version conflict (expected v${input.expectedVersion}, found v${currentVersion}). Reload before signing.`,
        });
        return;
      }

      const transitionCheck = canExecuteTransition({
        from: docData.status,
        to: 'signed',
        actorUid,
        actorRole,
        docOwnerId: docData.ownerId,
        assignedReviewerId: docData.reviewerId,
        assignedApproverId: docData.approverId,
      });

      if (!transitionCheck.allowed) {
        res.status(403).json({
          error: transitionCheck.reason || 'Insufficient signing authority or invalid workflow state.',
        });
        return;
      }

      const actorName = (userSnap?.data?.displayName || req.user!.name || req.user!.email || 'LHSE Executive').slice(0, 120);
      const signedAt = formatTimestampVientiane();
      const signingConsentAt = new Date().toISOString();

      const proof = computeHmacIntegrityProof({
        documentId: docData.id,
        docNumber: docData.docNumber,
        title: docData.title,
        contentHtml: docData.contentHtml,
        version: currentVersion,
        signerUid: actorUid,
        signedAt,
      });

      const qrVerifyToken =
        docData.qrVerifyToken && isValidVerificationTokenFormat(docData.qrVerifyToken)
          ? docData.qrVerifyToken
          : generateVerificationToken();

      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const nextVersion = currentVersion + 1;

      const writes: CommitWriteItem[] = [
        {
          docPath: `documents/${docData.id}`,
          fields: {
            status: 'signed',
            approverId: actorUid,
            approverName: actorName,
            signatureHash: proof.signatureHash,
            integrityProofType: proof.integrityProofType,
            signedAt,
            signedByUid: actorUid,
            signedByName: actorName,
            signingConsentAt,
            qrVerifyToken,
            version: nextVersion,
          },
          updateMaskFields: [
            'status',
            'approverId',
            'approverName',
            'signatureHash',
            'integrityProofType',
            'signedAt',
            'signedByUid',
            'signedByName',
            'signingConsentAt',
            'qrVerifyToken',
            'version',
          ],
          serverTimestampFields: ['updatedAt'],
          precondition: { updateTime: docSnap.updateTime },
        },
        {
          docPath: `documents/${docData.id}/auditLogs/${logId}`,
          fields: {
            id: logId,
            documentId: docData.id,
            action: 'SIGN_INTEGRITY_PROOF',
            actorId: actorUid,
            actorName,
            fromStatus: docData.status,
            toStatus: 'signed',
            comment: `Applied HMAC-SHA256 integrity proof (v${currentVersion} -> v${nextVersion})`,
          },
          serverTimestampFields: ['createdAt'],
          precondition: { exists: false },
        },
        {
          docPath: `verificationTokens/${qrVerifyToken}`,
          fields: {
            token: qrVerifyToken,
            docNumber: docData.registryCode || docData.docNumber,
            registryCode: docData.registryCode || '',
            issuingOrg: 'Lao Holding State Enterprise (LHSE)',
            department: docData.department,
            docType: docData.docType,
            issueDate: docData.signedAt || signedAt,
            signedAt,
            verificationStatus: 'valid',
            revocationStatus: 'active',
            integrityProofType: proof.integrityProofType,
            isConfidential: docData.priority === 'confidential',
          },
          serverTimestampFields: ['updatedAt'],
        },
      ];

      if (docData.ownerId && docData.ownerId !== actorUid) {
        const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        writes.push({
          docPath: `notifications/${notifId}`,
          fields: {
            id: notifId,
            recipientId: docData.ownerId,
            documentId: docData.id,
            docTitle: docData.title,
            type: 'signed',
            dedupeKey: `signed:${docData.id}:v${nextVersion}`,
            messageLo: `ເອກະສານ "${docData.title}" ໄດ້ຮັບການຢັ້ງຢືນ HMAC ໂດຍ ${actorName}`,
            messageEn: `Document "${docData.title}" integrity proof signed by ${actorName}`,
            read: false,
          },
          serverTimestampFields: ['createdAt'],
          precondition: { exists: false },
        });
      }

      const commitResult = await commitFirestoreWritesRest(writes, idToken);
      if (!commitResult.ok) {
        const status = commitResult.status === 409 ? 409 : commitResult.status === 403 ? 403 : 500;
        res.status(status).json({
          error:
            status === 409
              ? 'Concurrent document modification detected during signing. Please reload.'
              : `Failed to persist integrity proof atomically (${commitResult.status}): ${commitResult.errorText || 'unknown error'}`,
        });
        return;
      }

      res.json({
        status: 'signed',
        integrityProofType: proof.integrityProofType,
        signatureHash: proof.signatureHash,
        signedAt,
        signingConsentAt,
        qrVerifyToken,
        signerUid: actorUid,
        signerName: actorName,
        version: nextVersion,
      });
    } catch (error) {
      next(error);
    }
  });

  /**
   * Atomic Sequential Official Registry Numbering & Issuance Endpoint
   */
  app.post('/api/documents/register', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = registerSchema.parse(req.body);
      const actorUid = req.user!.uid;
      const idToken = req.idToken!;

      const [actorRole, userSnap, settingsSnap] = await Promise.all([
        resolveUserRole(actorUid, req.user!.email, idToken),
        getFirestoreDocRest<{ displayName?: string }>(`users/${actorUid}`, idToken),
        getFirestoreDocRest<{ docNumberPrefix?: string; fiscalYear?: string }>('orgSettings/default', idToken),
      ]);

      const actorName = (userSnap?.data?.displayName || req.user!.name || req.user!.email || 'Registry Officer').slice(0, 120);
      const prefix = (settingsSnap?.data?.docNumberPrefix || 'LHSE').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'LHSE';
      const fiscalYear = settingsSnap?.data?.fiscalYear || String(new Date().getFullYear());

      const targetStatus: DocumentStatus = input.issueImmediately ? 'issued' : 'registered';

      for (let attempt = 0; attempt < 5; attempt++) {
        const docSnap = await getFirestoreDocRest<StoredDocument>(`documents/${input.documentId}`, idToken);
        if (!docSnap) {
          res.status(404).json({ error: 'Document not found' });
          return;
        }
        const docData = docSnap.data;
        const currentVersion = Number(docData.version || 1);
        if (input.expectedVersion !== undefined && input.expectedVersion !== currentVersion && attempt === 0) {
          res.status(409).json({ error: 'Document version conflict. Please reload before registering.' });
          return;
        }

        const check = canExecuteTransition({
          from: docData.status,
          to: targetStatus,
          actorUid,
          actorRole,
          docOwnerId: docData.ownerId,
          assignedReviewerId: docData.reviewerId,
          assignedApproverId: docData.approverId,
        });
        if (!check.allowed) {
          res.status(403).json({ error: check.reason || 'Insufficient authority to register/issue document.' });
          return;
        }

        const deptCode = getDepartmentCode(docData.department, docData.departmentId);
        const seqId = `${prefix}_${deptCode}_${fiscalYear}`.replace(/[^a-zA-Z0-9_-]/g, '_');
        const seqSnap = await getFirestoreDocRest<{ lastNumber?: number }>(`sequences/${seqId}`, idToken);
        const nextNum = Number(seqSnap?.data?.lastNumber || 0) + 1;
        const registryCode =
          docData.registryCode || `${prefix}-${deptCode}-${fiscalYear}-${String(nextNum).padStart(4, '0')}`;
        const qrVerifyToken =
          docData.qrVerifyToken && isValidVerificationTokenFormat(docData.qrVerifyToken)
            ? docData.qrVerifyToken
            : generateVerificationToken();
        const issuedAt = formatTimestampVientiane();
        const nextVersion = currentVersion + 1;
        const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

        const writes: Array<Parameters<typeof commitFirestoreWritesRest>[0][number]> = [
          {
            docPath: `documents/${docData.id}`,
            fields: {
              status: targetStatus,
              registryCode,
              docNumber: docData.docNumber.startsWith('DRAFT-') ? registryCode : docData.docNumber,
              qrVerifyToken,
              issuedAt: input.issueImmediately ? issuedAt : '',
              version: nextVersion,
            },
            updateMaskFields: ['status', 'registryCode', 'docNumber', 'qrVerifyToken', 'issuedAt', 'version'],
            serverTimestampFields: ['updatedAt'],
            precondition: { updateTime: docSnap.updateTime },
          },
          {
            docPath: `documents/${docData.id}/auditLogs/${logId}`,
            fields: {
              id: logId,
              documentId: docData.id,
              action: input.issueImmediately ? 'ISSUE_DOCUMENT' : 'ASSIGN_REGISTRY',
              actorId: actorUid,
              actorName,
              fromStatus: docData.status,
              toStatus: targetStatus,
              comment: `Assigned official sequential registry code ${registryCode}`,
            },
            serverTimestampFields: ['createdAt'],
            precondition: { exists: false },
          },
          {
            docPath: `verificationTokens/${qrVerifyToken}`,
            fields: {
              token: qrVerifyToken,
              docNumber: registryCode,
              registryCode,
              issuingOrg: 'Lao Holding State Enterprise (LHSE)',
              department: docData.department,
              docType: docData.docType,
              issueDate: issuedAt,
              signedAt: docData.signedAt || issuedAt,
              verificationStatus: 'valid',
              revocationStatus: 'active',
              integrityProofType: 'HMAC-SHA256-INTEGRITY-PROOF',
              isConfidential: docData.priority === 'confidential',
            },
            serverTimestampFields: ['updatedAt'],
          },
        ];

        if (!docData.registryCode) {
          writes.unshift({
            docPath: `sequences/${seqId}`,
            fields: {
              id: seqId,
              prefix,
              departmentCode: deptCode,
              fiscalYear,
              lastNumber: nextNum,
              updatedBy: actorUid,
            },
            serverTimestampFields: ['updatedAt'],
            precondition: seqSnap ? { updateTime: seqSnap.updateTime } : { exists: false },
          });
        }

        if (docData.ownerId && docData.ownerId !== actorUid) {
          const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          writes.push({
            docPath: `notifications/${notifId}`,
            fields: {
              id: notifId,
              recipientId: docData.ownerId,
              documentId: docData.id,
              docTitle: docData.title,
              type: input.issueImmediately ? 'issued' : 'registered',
              dedupeKey: `${targetStatus}:${docData.id}:v${nextVersion}`,
              messageLo: `ເອກະສານ "${docData.title}" ໄດ້ລົງທະບຽນເລກທີ ${registryCode}`,
              messageEn: `Document "${docData.title}" registered with official number ${registryCode}`,
              read: false,
            },
            serverTimestampFields: ['createdAt'],
            precondition: { exists: false },
          });
        }

        const commitResult = await commitFirestoreWritesRest(writes, idToken);
        if (commitResult.ok) {
          res.json({
            status: targetStatus,
            registryCode,
            qrVerifyToken,
            issuedAt: input.issueImmediately ? issuedAt : '',
            version: nextVersion,
          });
          return;
        }
        if (commitResult.status !== 409) {
          res.status(commitResult.status === 403 ? 403 : 500).json({
            error: `Registry commit failed (${commitResult.status}): ${commitResult.errorText || 'unknown error'}`,
          });
          return;
        }
      }

      res.status(409).json({ error: 'High concurrency on sequential registry counter. Please retry.' });
    } catch (error) {
      next(error);
    }
  });

  /**
   * Document Revocation Endpoint (Marks document & public QR token as revoked)
   */
  app.post('/api/documents/revoke', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = revokeSchema.parse(req.body);
      const actorUid = req.user!.uid;
      const idToken = req.idToken!;

      const [actorRole, userSnap, docSnap] = await Promise.all([
        resolveUserRole(actorUid, req.user!.email, idToken),
        getFirestoreDocRest<{ displayName?: string }>(`users/${actorUid}`, idToken),
        getFirestoreDocRest<StoredDocument>(`documents/${input.documentId}`, idToken),
      ]);

      if (!docSnap) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }

      const docData = docSnap.data;
      const check = canExecuteTransition({
        from: docData.status,
        to: 'revoked',
        actorUid,
        actorRole,
        docOwnerId: docData.ownerId,
        assignedReviewerId: docData.reviewerId,
        assignedApproverId: docData.approverId,
      });

      if (!check.allowed) {
        res.status(403).json({ error: check.reason || 'Insufficient authority to revoke document.' });
        return;
      }

      const actorName = (userSnap?.data?.displayName || req.user!.name || req.user!.email || 'Executive').slice(0, 120);
      const revokedAt = formatTimestampVientiane();
      const nextVersion = Number(docData.version || 1) + 1;
      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const writes: Array<Parameters<typeof commitFirestoreWritesRest>[0][number]> = [
        {
          docPath: `documents/${docData.id}`,
          fields: {
            status: 'revoked',
            revokedAt,
            revocationReason: input.reason,
            version: nextVersion,
          },
          updateMaskFields: ['status', 'revokedAt', 'revocationReason', 'version'],
          serverTimestampFields: ['updatedAt'],
          precondition: { updateTime: docSnap.updateTime },
        },
        {
          docPath: `documents/${docData.id}/auditLogs/${logId}`,
          fields: {
            id: logId,
            documentId: docData.id,
            action: 'REVOKE_DOCUMENT',
            actorId: actorUid,
            actorName,
            fromStatus: docData.status,
            toStatus: 'revoked',
            comment: input.reason,
          },
          serverTimestampFields: ['createdAt'],
          precondition: { exists: false },
        },
      ];

      if (docData.qrVerifyToken && isValidVerificationTokenFormat(docData.qrVerifyToken)) {
        writes.push({
          docPath: `verificationTokens/${docData.qrVerifyToken}`,
          fields: {
            verificationStatus: 'revoked',
            revocationStatus: 'revoked',
            revokedAt,
            revocationReason: input.reason,
          },
          updateMaskFields: ['verificationStatus', 'revocationStatus', 'revokedAt', 'revocationReason'],
          serverTimestampFields: ['updatedAt'],
        });
      }

      const commitResult = await commitFirestoreWritesRest(writes, idToken);
      if (!commitResult.ok) {
        res.status(commitResult.status === 409 ? 409 : 500).json({
          error: `Revocation failed (${commitResult.status}): ${commitResult.errorText || 'unknown error'}`,
        });
        return;
      }

      res.json({ status: 'revoked', revokedAt, revocationReason: input.reason, version: nextVersion });
    } catch (error) {
      next(error);
    }
  });

  /**
   * Public QR Verification Endpoint (No confidential body or private metadata leaked)
   */
  app.get('/api/verify/:token', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const clientIp = req.ip || 'public';
      const rate = verifyRateLimiter.check(`verify:${clientIp}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'Too many verification requests. Please try again shortly.' });
        return;
      }

      const token = String(req.params.token || '').trim();
      if (!isValidVerificationTokenFormat(token)) {
        res.status(400).json({ valid: false, error: 'Invalid verification token format.' });
        return;
      }

      const snap = await getFirestoreDocRest<Record<string, unknown>>(`verificationTokens/${token}`);
      if (!snap) {
        res.status(404).json({
          valid: false,
          verificationStatus: 'not_found',
          error: 'Verification token was not found or document has not been officially issued.',
        });
        return;
      }

      const data = snap.data;
      const isRevoked = data.revocationStatus === 'revoked' || data.verificationStatus === 'revoked';

      res.json({
        valid: !isRevoked && data.verificationStatus === 'valid',
        token: data.token,
        docNumber: data.docNumber || data.registryCode,
        registryCode: data.registryCode || data.docNumber,
        issuingOrg: data.issuingOrg || 'Lao Holding State Enterprise (LHSE)',
        department: data.department || '',
        docType: data.docType || 'official_letter',
        issueDate: data.issueDate || data.signedAt || '',
        signedAt: data.signedAt || '',
        verificationStatus: isRevoked ? 'revoked' : data.verificationStatus || 'valid',
        revocationStatus: isRevoked ? 'revoked' : 'active',
        revokedAt: data.revokedAt || '',
        revocationReason: data.revocationReason || '',
        integrityProofType: data.integrityProofType || 'HMAC-SHA256-INTEGRITY-PROOF',
        isConfidential: Boolean(data.isConfidential),
      });
    } catch (error) {
      next(error);
    }
  });

  // Centralized error handling middleware (sanitized safe responses)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof z.ZodError) {
      res.status(400).json({
        error: 'Validation failed',
        details: err.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
      });
      return;
    }

    const customStatus = (err as { statusCode?: number })?.statusCode;
    const rawMessage = err instanceof Error ? err.message : 'Internal server error';
    const isGeminiMisconfig =
      rawMessage.includes('GEMINI_API_KEY') || rawMessage.includes('PERMISSION_DENIED');
    const isTimeout = rawMessage.toLowerCase().includes('timed out') || rawMessage.toLowerCase().includes('abort');

    const statusCode = customStatus || (isGeminiMisconfig ? 503 : isTimeout ? 504 : 500);
    const safeMessage =
      statusCode === 500 && process.env.NODE_ENV === 'production'
        ? 'An internal server error occurred.'
        : rawMessage;

    res.status(statusCode).json({ error: safeMessage });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LHSE Smart Document AI V2.0 server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
