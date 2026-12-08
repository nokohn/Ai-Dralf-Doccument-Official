import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { z } from 'zod';
import { DOCUMENT_TYPE_IDS } from './src/config/documentTypes.ts';
import {
  canExecuteTransition,
  WORKFLOW_STATUS_IDS,
  type DocumentStatus,
} from './src/config/workflowMatrix.ts';
import {
  isBootstrapAdminEmail,
  requireAdminRole,
  requireAuth,
  resolveUserRole,
} from './server/authMiddleware.ts';
import {
  type CommitWriteItem,
  commitFirestoreWritesRest,
  getFirestoreDocRest,
  listFirestoreCollectionRest,
} from './server/firestoreRest.ts';
import {
  ALLOWED_GEMINI_MODELS,
  generateOfficialDraft,
  getAiUsageMetrics,
  getConfiguredModel,
  refineOfficialDocument,
  setConfiguredModel,
} from './server/geminiService.ts';
import {
  buildCanonicalIntegrityPayload,
  computeHmacIntegrityProof,
  constantTimeCompareHex,
  formatRegistryNumber,
  formatTimestampVientiane,
  generateVerificationToken,
  getDocumentSigningSecret,
  getSigningKeyRegistry,
  hashIdempotencyKey,
  isValidVerificationTokenFormat,
  SlidingWindowRateLimiter,
  verifyHmacIntegrityProof,
} from './server/security.ts';
import {
  executeServerWorkflowTransition,
  loadWorkflowPolicy,
  type StoredDocumentRecord,
} from './server/workflowEngine.ts';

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
    'rewrite_selection',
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
  customInstruction: z.string().max(1000).optional(),
  confidentialAiApproved: z.boolean().optional(),
});

const transitionSchema = z.object({
  toStatus: z.enum(WORKFLOW_STATUS_IDS),
  comment: z.string().max(1000).optional(),
  reviewerId: z.string().max(128).optional(),
  reviewerName: z.string().max(120).optional(),
  approverId: z.string().max(128).optional(),
  approverName: z.string().max(120).optional(),
  expectedVersion: z.number().int().min(1).optional(),
  idempotencyKey: z.string().min(4).max(128).optional(),
});

const signHashSchema = z.object({
  documentId: z.string().regex(validIdRegex, 'Invalid document ID format'),
  consentConfirmed: z.literal(true, {
    error: 'Explicit executive signing consent confirmation is required.',
  }),
  expectedVersion: z.number().int().min(1).optional(),
  idempotencyKey: z.string().min(4).max(128).optional(),
});

const registerSchema = z.object({
  documentId: z.string().regex(validIdRegex, 'Invalid document ID format'),
  issueImmediately: z.boolean().default(false),
  rotateQrToken: z.boolean().default(false),
  expectedVersion: z.number().int().min(1).optional(),
  idempotencyKey: z.string().min(4).max(128).optional(),
});

const revokeSchema = z.object({
  documentId: z.string().regex(validIdRegex, 'Invalid document ID format'),
  reason: z.string().min(5).max(1000),
  expectedVersion: z.number().int().min(1).optional(),
});

const aiConfigSchema = z.object({
  model: z.enum(ALLOWED_GEMINI_MODELS),
});

const orgSettingsSchema = z.object({
  id: z.string().regex(validIdRegex).default('default'),
  orgNameLo: z.string().min(1).max(200),
  orgNameEn: z.string().min(1).max(200),
  orgShortCode: z.string().min(1).max(24).default('LHSE'),
  defaultAiModel: z.enum(ALLOWED_GEMINI_MODELS).default('gemini-4-hydrogen'),
  defaultLanguage: z.enum(['lo', 'en']).default('lo'),
  docNumberPrefix: z.string().min(1).max(24),
  docNumberFormat: z.string().min(4).max(64).default('{PREFIX}-{DEPT}-{YEAR}-{SEQ}'),
  fiscalYear: z.string().min(4).max(16),
  allowConfidentialAi: z.boolean().default(false),
  defaultRetentionYears: z.number().int().min(1).max(99).default(10),
  backupScheduleNotes: z.string().max(1000).optional(),
  defaultMargins: z
    .object({
      topMm: z.number().min(10).max(50),
      rightMm: z.number().min(10).max(50),
      bottomMm: z.number().min(10).max(50),
      leftMm: z.number().min(10).max(50),
    })
    .optional(),
});

const workflowConfigSchema = z.object({
  id: z.string().regex(validIdRegex).default('default'),
  nameLo: z.string().min(1).max(120),
  nameEn: z.string().min(1).max(120),
  requireReviewerBeforeExecutive: z.boolean(),
  requireExecutiveConsentForProof: z.boolean(),
  autoAssignRegistryOnIssue: z.boolean(),
  allowSelfReview: z.boolean(),
});

const departmentSchema = z.object({
  id: z.string().regex(validIdRegex).optional(),
  code: z.string().min(2).max(16),
  nameLo: z.string().min(1).max(120),
  nameEn: z.string().min(1).max(120),
  headUid: z.string().max(128).optional(),
  headName: z.string().max(120).optional(),
  active: z.boolean().default(true),
});

const divisionSchema = z.object({
  id: z.string().regex(validIdRegex).optional(),
  code: z.string().min(2).max(16),
  departmentId: z.string().min(1).max(64),
  nameLo: z.string().min(1).max(120),
  nameEn: z.string().min(1).max(120),
  active: z.boolean().default(true),
});

const positionSchema = z.object({
  id: z.string().regex(validIdRegex).optional(),
  code: z.string().min(2).max(16),
  titleLo: z.string().min(1).max(120),
  titleEn: z.string().min(1).max(120),
  level: z.enum(['staff', 'supervisor', 'manager', 'executive']).default('staff'),
  active: z.boolean().default(true),
});

const employeeImportSchema = z.object({
  employees: z
    .array(
      z.object({
        employeeCode: z.string().min(2).max(32),
        fullNameLo: z.string().min(1).max(120),
        fullNameEn: z.string().max(120).default(''),
        email: z.string().email().max(256),
        departmentCode: z.string().min(1).max(32),
        divisionCode: z.string().max(32).optional(),
        positionTitle: z.string().min(1).max(120),
        defaultRole: z.enum(['staff', 'reviewer', 'executive', 'admin']).default('staff'),
        active: z.boolean().default(true),
      })
    )
    .min(1)
    .max(200),
});

const stampSchema = z.object({
  id: z.string().regex(validIdRegex).optional(),
  nameLo: z.string().min(1).max(120),
  nameEn: z.string().min(1).max(120),
  departmentId: z.string().min(1).max(64),
  stampTextLo: z.string().min(1).max(160),
  stampTextEn: z.string().min(1).max(160),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#087C60'),
  active: z.boolean().default(true),
});

const userRoleUpdateSchema = z.object({
  role: z.enum(['staff', 'reviewer', 'executive', 'admin']),
  active: z.boolean().default(true),
});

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
    const err = new Error(
      'Confidential documents require explicit user and organizational authorization before invoking Gemini AI.'
    );
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
  const settings = await getFirestoreDocRest<{ allowConfidentialAi?: boolean }>('orgSettings/default', idToken);
  if (settings && settings.data.allowConfidentialAi === false) {
    const err = new Error(
      'Organization policy disables external Gemini AI processing for confidential documents.'
    );
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
}

function writeAdminAuditLog(
  action: string,
  targetPath: string,
  actorUid: string,
  actorName: string,
  summary: string
): CommitWriteItem {
  const logId = `alog_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return {
    docPath: `adminAuditLogs/${logId}`,
    fields: {
      id: logId,
      action,
      targetPath,
      actorUid,
      actorName,
      summary: summary.slice(0, 500),
    },
    serverTimestampFields: ['createdAt'],
    precondition: { exists: false },
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1.5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const registry = getSigningKeyRegistry();
    res.json({
      status: 'ok',
      version: '3.0.0',
      organization: 'Lao Holding State Enterprise (LHSE)',
      timezone: 'Asia/Vientiane',
      aiModel: getConfiguredModel(),
      activeSigningKeyId: registry.activeKeyId,
      signingSecretConfigured: Boolean(
        (process.env.DOCUMENT_SIGNING_SECRET && process.env.DOCUMENT_SIGNING_SECRET.length >= 32) ||
          process.env.DOCUMENT_SIGNING_KEYS
      ),
      aiUsage: getAiUsageMetrics(),
    });
  });

  app.get('/api/auth/session', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const role = await resolveUserRole(req.user!.uid, req.user!.email, req.idToken!);
      res.json({
        uid: req.user!.uid,
        email: req.user!.email,
        emailVerified: req.user!.emailVerified,
        role,
        isBootstrapAdmin: isBootstrapAdminEmail(req.user!.email),
      });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/config/ai', requireAuth, (_req: Request, res: Response) => {
    res.json({
      activeModel: getConfiguredModel(),
      supportedModels: ALLOWED_GEMINI_MODELS,
      usage: getAiUsageMetrics(),
    });
  });

  app.patch('/api/config/ai', requireAuth, requireAdminRole, (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = aiConfigSchema.parse(req.body);
      const updated = setConfiguredModel(parsed.model);
      res.json({ activeModel: updated, supportedModels: ALLOWED_GEMINI_MODELS, usage: getAiUsageMetrics() });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/ai/draft', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    const clientAbort = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) clientAbort.abort();
    });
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
        abortSignal: clientAbort.signal,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/ai/refine', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    const clientAbort = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) clientAbort.abort();
    });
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
        const docSnap = await getFirestoreDocRest<StoredDocumentRecord>(
          `documents/${input.documentId}`,
          req.idToken
        );
        if (!docSnap) {
          res.status(404).json({ error: 'Document not found' });
          return;
        }
        await assertConfidentialAiAuthorized(
          docSnap.data.priority,
          input.confidentialAiApproved,
          req.idToken!
        );
      }

      const result = await refineOfficialDocument({
        action: input.action,
        contentHtml: input.contentHtml,
        language: input.language,
        docType: input.docType,
        customInstruction: input.customInstruction,
        abortSignal: clientAbort.signal,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  /**
   * Central Server-Side Workflow Transition Endpoint
   */
  app.post('/api/documents/:id/transition', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const documentId = String(req.params.id || '').trim();
      if (!validIdRegex.test(documentId)) {
        res.status(400).json({ error: 'Invalid document ID format.' });
        return;
      }
      const input = transitionSchema.parse(req.body);
      const actorUid = req.user!.uid;
      const idToken = req.idToken!;

      const [actorRole, userSnap] = await Promise.all([
        resolveUserRole(actorUid, req.user!.email, idToken),
        getFirestoreDocRest<{ displayName?: string }>(`users/${actorUid}`, idToken).catch(() => null),
      ]);
      const actorName = (
        userSnap?.data?.displayName ||
        req.user!.name ||
        req.user!.email ||
        'LHSE Officer'
      ).slice(0, 120);

      const result = await executeServerWorkflowTransition({
        documentId,
        toStatus: input.toStatus,
        actorUid,
        actorRole,
        actorName,
        idToken,
        comment: input.comment,
        reviewerId: input.reviewerId,
        reviewerName: input.reviewerName,
        approverId: input.approverId,
        approverName: input.approverName,
        expectedVersion: input.expectedVersion,
        idempotencyKey: input.idempotencyKey,
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  /**
   * Hardened Integrity Proof Signing Endpoint with Immutable Signed Snapshot
   */
  app.post('/api/documents/sign-hash', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = signHashSchema.parse(req.body);
      const actorUid = req.user!.uid;
      const idToken = req.idToken!;

      let idemDocPath: string | null = null;
      if (input.idempotencyKey) {
        const idemId = hashIdempotencyKey(`sign:${input.documentId}`, actorUid, input.idempotencyKey);
        idemDocPath = `idempotencyKeys/${idemId}`;
        const existingIdem = await getFirestoreDocRest<{ result?: Record<string, unknown> }>(
          idemDocPath,
          idToken
        ).catch(() => null);
        if (existingIdem?.data?.result) {
          res.json({ ...existingIdem.data.result, idempotentReplay: true });
          return;
        }
      }

      const [actorRole, userSnap, docSnap, policy] = await Promise.all([
        resolveUserRole(actorUid, req.user!.email, idToken),
        getFirestoreDocRest<{ displayName?: string }>(`users/${actorUid}`, idToken),
        getFirestoreDocRest<StoredDocumentRecord>(`documents/${input.documentId}`, idToken),
        loadWorkflowPolicy(idToken),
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

      if (!policy.allowSelfReview && docData.ownerId === actorUid && actorRole !== 'admin') {
        res.status(403).json({ error: 'Self-signing is disabled by organization workflow policy.' });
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

      const actorName = (
        userSnap?.data?.displayName ||
        req.user!.name ||
        req.user!.email ||
        'LHSE Executive'
      ).slice(0, 120);
      const signedAt = formatTimestampVientiane();
      const signingConsentAt = new Date().toISOString();
      const nextVersion = currentVersion + 1;
      const snapshotId = `sig_${docData.id}_v${nextVersion}_${crypto.randomBytes(4).toString('hex')}`;

      const proof = computeHmacIntegrityProof({
        snapshotId,
        documentId: docData.id,
        docNumber: docData.docNumber,
        registryCode: docData.registryCode || '',
        title: docData.title,
        docType: docData.docType,
        department: docData.department,
        recipient: docData.recipient || '',
        references: docData.references || '',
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

      const writes: CommitWriteItem[] = [
        {
          docPath: `signedSnapshots/${snapshotId}`,
          fields: {
            id: snapshotId,
            snapshotType: 'signed',
            documentId: docData.id,
            docNumber: docData.docNumber,
            registryCode: docData.registryCode || '',
            title: docData.title,
            titleEn: docData.titleEn || '',
            docType: docData.docType,
            language: docData.language || 'lo',
            department: docData.department,
            recipient: docData.recipient || '',
            references: docData.references || '',
            contentHtml: docData.contentHtml,
            summary: docData.summary || '',
            version: currentVersion,
            signerUid: actorUid,
            signerName: actorName,
            signedAt,
            signingConsentAt,
            signingKeyId: proof.signingKeyId,
            contentDigest: proof.contentDigest,
            signatureHash: proof.signatureHash,
            integrityProofType: proof.integrityProofType,
            qrVerifyToken,
          },
          serverTimestampFields: ['createdAt'],
          precondition: { exists: false },
        },
        {
          docPath: `documents/${docData.id}`,
          fields: {
            status: 'signed',
            approverId: actorUid,
            approverName: actorName,
            signatureHash: proof.signatureHash,
            integrityProofType: proof.integrityProofType,
            signingKeyId: proof.signingKeyId,
            latestSignedSnapshotId: snapshotId,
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
            'signingKeyId',
            'latestSignedSnapshotId',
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
            comment: `Applied HMAC-SHA256 integrity proof (key=${proof.signingKeyId}, snapshot=${snapshotId}, v${currentVersion} -> v${nextVersion})`,
          },
          serverTimestampFields: ['createdAt'],
          precondition: { exists: false },
        },
        {
          docPath: `verificationTokens/${qrVerifyToken}`,
          fields: {
            token: qrVerifyToken,
            documentId: docData.id,
            signedSnapshotId: snapshotId,
            issuedSnapshotId: docData.latestIssuedSnapshotId || '',
            docNumber: docData.registryCode || docData.docNumber,
            registryCode: docData.registryCode || '',
            issuingOrg: 'Lao Holding State Enterprise (LHSE)',
            department: docData.department,
            docType: docData.docType,
            issueDate: docData.issuedAt || '',
            signedAt,
            verificationStatus: docData.issuedAt ? 'valid' : 'pending',
            revocationStatus: 'active',
            signingKeyId: proof.signingKeyId,
            contentDigest: proof.contentDigest,
            signatureHash: proof.signatureHash,
            signerUid: actorUid,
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

      const responsePayload = {
        status: 'signed' as const,
        snapshotId,
        signingKeyId: proof.signingKeyId,
        integrityProofType: proof.integrityProofType,
        signatureHash: proof.signatureHash,
        signedAt,
        signingConsentAt,
        qrVerifyToken,
        signerUid: actorUid,
        signerName: actorName,
        version: nextVersion,
      };

      if (idemDocPath) {
        const idemId = idemDocPath.split('/')[1];
        writes.push({
          docPath: idemDocPath,
          fields: {
            id: idemId,
            actorUid,
            scope: `sign:${docData.id}`,
            result: responsePayload,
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

      res.json(responsePayload);
    } catch (error) {
      next(error);
    }
  });

  /**
   * Atomic Sequential Official Registry Numbering & Issuance Endpoint with Immutable Issued Snapshot
   */
  app.post('/api/documents/register', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = registerSchema.parse(req.body);
      const actorUid = req.user!.uid;
      const idToken = req.idToken!;

      let idemDocPath: string | null = null;
      if (input.idempotencyKey) {
        const idemId = hashIdempotencyKey(
          `register:${input.documentId}:${input.issueImmediately}`,
          actorUid,
          input.idempotencyKey
        );
        idemDocPath = `idempotencyKeys/${idemId}`;
        const existingIdem = await getFirestoreDocRest<{ result?: Record<string, unknown> }>(
          idemDocPath,
          idToken
        ).catch(() => null);
        if (existingIdem?.data?.result) {
          res.json({ ...existingIdem.data.result, idempotentReplay: true });
          return;
        }
      }

      const [actorRole, userSnap, settingsSnap] = await Promise.all([
        resolveUserRole(actorUid, req.user!.email, idToken),
        getFirestoreDocRest<{ displayName?: string }>(`users/${actorUid}`, idToken),
        getFirestoreDocRest<{
          docNumberPrefix?: string;
          docNumberFormat?: string;
          fiscalYear?: string;
        }>('orgSettings/default', idToken),
      ]);

      const actorName = (
        userSnap?.data?.displayName ||
        req.user!.name ||
        req.user!.email ||
        'Registry Officer'
      ).slice(0, 120);
      const prefix =
        (settingsSnap?.data?.docNumberPrefix || 'LHSE').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) ||
        'LHSE';
      const pattern = settingsSnap?.data?.docNumberFormat || '{PREFIX}-{DEPT}-{YEAR}-{SEQ}';
      const fiscalYear = settingsSnap?.data?.fiscalYear || String(new Date().getFullYear());
      const targetStatus: DocumentStatus = input.issueImmediately ? 'issued' : 'registered';

      for (let attempt = 0; attempt < 5; attempt++) {
        const docSnap = await getFirestoreDocRest<StoredDocumentRecord>(
          `documents/${input.documentId}`,
          idToken
        );
        if (!docSnap) {
          res.status(404).json({ error: 'Document not found' });
          return;
        }
        const docData = docSnap.data;
        const currentVersion = Number(docData.version || 1);
        if (
          input.expectedVersion !== undefined &&
          input.expectedVersion !== currentVersion &&
          attempt === 0
        ) {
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
          docData.registryCode ||
          formatRegistryNumber({
            pattern,
            prefix,
            deptCode,
            fiscalYear,
            seq: nextNum,
          });

        const oldToken =
          docData.qrVerifyToken && isValidVerificationTokenFormat(docData.qrVerifyToken)
            ? docData.qrVerifyToken
            : '';
        const qrVerifyToken =
          input.rotateQrToken || !oldToken ? generateVerificationToken() : oldToken;

        const issuedAt = formatTimestampVientiane();
        const nextVersion = currentVersion + 1;
        const issuedSnapshotId = `iss_${docData.id}_v${nextVersion}_${crypto.randomBytes(4).toString('hex')}`;
        const signerUid = docData.signedByUid || docData.approverId || actorUid;
        const signerName = docData.signedByName || docData.approverName || actorName;
        const signedAt = docData.signedAt || issuedAt;
        const finalDocNumber = docData.docNumber.startsWith('DRAFT-') ? registryCode : docData.docNumber;

        const proof = computeHmacIntegrityProof({
          snapshotId: issuedSnapshotId,
          documentId: docData.id,
          docNumber: finalDocNumber,
          registryCode,
          title: docData.title,
          docType: docData.docType,
          department: docData.department,
          recipient: docData.recipient || '',
          references: docData.references || '',
          contentHtml: docData.contentHtml,
          version: nextVersion,
          signerUid,
          signedAt,
        });

        const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

        const writes: CommitWriteItem[] = [
          {
            docPath: `issuedSnapshots/${issuedSnapshotId}`,
            fields: {
              id: issuedSnapshotId,
              snapshotType: 'issued',
              documentId: docData.id,
              docNumber: finalDocNumber,
              registryCode,
              title: docData.title,
              titleEn: docData.titleEn || '',
              docType: docData.docType,
              language: docData.language || 'lo',
              department: docData.department,
              recipient: docData.recipient || '',
              references: docData.references || '',
              contentHtml: docData.contentHtml,
              summary: docData.summary || '',
              version: nextVersion,
              signerUid,
              signerName,
              signedAt,
              issuedAt: input.issueImmediately ? issuedAt : '',
              issuedByUid: actorUid,
              issuedByName: actorName,
              signingKeyId: proof.signingKeyId,
              contentDigest: proof.contentDigest,
              signatureHash: proof.signatureHash,
              integrityProofType: proof.integrityProofType,
              qrVerifyToken,
            },
            serverTimestampFields: ['createdAt'],
            precondition: { exists: false },
          },
          {
            docPath: `documents/${docData.id}`,
            fields: {
              status: targetStatus,
              registryCode,
              docNumber: finalDocNumber,
              qrVerifyToken,
              latestIssuedSnapshotId: issuedSnapshotId,
              signingKeyId: proof.signingKeyId,
              signatureHash: docData.signatureHash || proof.signatureHash,
              integrityProofType: proof.integrityProofType,
              issuedAt: input.issueImmediately ? issuedAt : '',
              version: nextVersion,
            },
            updateMaskFields: [
              'status',
              'registryCode',
              'docNumber',
              'qrVerifyToken',
              'latestIssuedSnapshotId',
              'signingKeyId',
              'signatureHash',
              'integrityProofType',
              'issuedAt',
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
              action: input.issueImmediately ? 'ISSUE_DOCUMENT' : 'ASSIGN_REGISTRY',
              actorId: actorUid,
              actorName,
              fromStatus: docData.status,
              toStatus: targetStatus,
              comment: `Assigned official sequential registry code ${registryCode} (snapshot=${issuedSnapshotId})`,
            },
            serverTimestampFields: ['createdAt'],
            precondition: { exists: false },
          },
          {
            docPath: `verificationTokens/${qrVerifyToken}`,
            fields: {
              token: qrVerifyToken,
              documentId: docData.id,
              signedSnapshotId: docData.latestSignedSnapshotId || '',
              issuedSnapshotId,
              docNumber: registryCode,
              registryCode,
              issuingOrg: 'Lao Holding State Enterprise (LHSE)',
              department: docData.department,
              docType: docData.docType,
              issueDate: issuedAt,
              signedAt,
              verificationStatus: input.issueImmediately ? 'valid' : 'pending',
              revocationStatus: 'active',
              signingKeyId: proof.signingKeyId,
              contentDigest: proof.contentDigest,
              signatureHash: proof.signatureHash,
              signerUid,
              integrityProofType: proof.integrityProofType,
              isConfidential: docData.priority === 'confidential',
            },
            serverTimestampFields: ['updatedAt'],
          },
        ];

        if (input.rotateQrToken && oldToken && oldToken !== qrVerifyToken) {
          writes.push({
            docPath: `verificationTokens/${oldToken}`,
            fields: {
              verificationStatus: 'superseded',
              supersededByToken: qrVerifyToken,
            },
            updateMaskFields: ['verificationStatus', 'supersededByToken'],
            serverTimestampFields: ['updatedAt'],
          });
        }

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

        const responsePayload = {
          status: targetStatus,
          registryCode,
          qrVerifyToken,
          issuedSnapshotId,
          signingKeyId: proof.signingKeyId,
          issuedAt: input.issueImmediately ? issuedAt : '',
          version: nextVersion,
        };

        if (idemDocPath) {
          const idemId = idemDocPath.split('/')[1];
          writes.push({
            docPath: idemDocPath,
            fields: {
              id: idemId,
              actorUid,
              scope: `register:${docData.id}`,
              result: responsePayload,
            },
            serverTimestampFields: ['createdAt'],
            precondition: { exists: false },
          });
        }

        const commitResult = await commitFirestoreWritesRest(writes, idToken);
        if (commitResult.ok) {
          res.json(responsePayload);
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
   * Document Revocation Endpoint
   */
  app.post('/api/documents/revoke', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = revokeSchema.parse(req.body);
      const actorUid = req.user!.uid;
      const idToken = req.idToken!;

      const [actorRole, userSnap, docSnap] = await Promise.all([
        resolveUserRole(actorUid, req.user!.email, idToken),
        getFirestoreDocRest<{ displayName?: string }>(`users/${actorUid}`, idToken),
        getFirestoreDocRest<StoredDocumentRecord>(`documents/${input.documentId}`, idToken),
      ]);

      if (!docSnap) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }

      const docData = docSnap.data;
      const currentVersion = Number(docData.version || 1);
      if (input.expectedVersion !== undefined && input.expectedVersion !== currentVersion) {
        res.status(409).json({ error: 'Document version conflict. Please reload before revoking.' });
        return;
      }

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

      const actorName = (
        userSnap?.data?.displayName ||
        req.user!.name ||
        req.user!.email ||
        'Executive'
      ).slice(0, 120);
      const revokedAt = formatTimestampVientiane();
      const nextVersion = currentVersion + 1;
      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const writes: CommitWriteItem[] = [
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
   * Authenticated Snapshot Reader for Immutable Preview & Export
   */
  app.get('/api/documents/:id/snapshot', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const documentId = String(req.params.id || '').trim();
      if (!validIdRegex.test(documentId)) {
        res.status(400).json({ error: 'Invalid document ID.' });
        return;
      }
      const idToken = req.idToken!;
      const docSnap = await getFirestoreDocRest<StoredDocumentRecord>(`documents/${documentId}`, idToken);
      if (!docSnap) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }

      const docData = docSnap.data;
      const snapshotPath = docData.latestIssuedSnapshotId
        ? `issuedSnapshots/${docData.latestIssuedSnapshotId}`
        : docData.latestSignedSnapshotId
        ? `signedSnapshots/${docData.latestSignedSnapshotId}`
        : null;

      if (!snapshotPath) {
        res.status(404).json({ error: 'No immutable snapshot exists for this document yet.' });
        return;
      }

      const snap = await getFirestoreDocRest<Record<string, unknown>>(snapshotPath, idToken);
      if (!snap) {
        res.status(404).json({ error: 'Snapshot record not found.' });
        return;
      }

      const s = snap.data;
      const canonical = buildCanonicalIntegrityPayload({
        snapshotId: String(s.id || ''),
        documentId: String(s.documentId || ''),
        docNumber: String(s.docNumber || ''),
        registryCode: String(s.registryCode || ''),
        title: String(s.title || ''),
        docType: String(s.docType || ''),
        department: String(s.department || ''),
        recipient: String(s.recipient || ''),
        references: String(s.references || ''),
        contentHtml: String(s.contentHtml || ''),
        version: Number(s.version || 1),
      });
      const recomputedDigest = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
      const digestMatches = constantTimeCompareHex(recomputedDigest, String(s.contentDigest || ''));
      const hmacCheck = verifyHmacIntegrityProof({
        snapshotId: String(s.id || ''),
        documentId: String(s.documentId || ''),
        contentDigest: String(s.contentDigest || ''),
        signatureHash: String(s.signatureHash || ''),
        signerUid: String(s.signerUid || ''),
        signedAt: String(s.signedAt || ''),
        signingKeyId: String(s.signingKeyId || 'default'),
      });

      res.json({
        snapshot: s,
        proofVerified: digestMatches && hmacCheck.valid,
        digestMatches,
        hmacValid: hmacCheck.valid,
      });
    } catch (error) {
      next(error);
    }
  });

  /**
   * Hardened Public QR Verification Endpoint
   * Returns explicit status taxonomy without leaking confidential body/title/recipient/PII.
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
        res.status(400).json({
          valid: false,
          verificationStatus: 'not_found',
          error: 'Invalid verification token format.',
        });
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
      const baseMeta = {
        token: data.token,
        docNumber: data.docNumber || data.registryCode || '',
        registryCode: data.registryCode || data.docNumber || '',
        issuingOrg: data.issuingOrg || 'Lao Holding State Enterprise (LHSE)',
        department: data.department || '',
        docType: data.docType || 'official_letter',
        issueDate: data.issueDate || data.signedAt || '',
        signedAt: data.signedAt || '',
        integrityProofType: data.integrityProofType || 'HMAC-SHA256-INTEGRITY-PROOF',
        signingKeyId: data.signingKeyId || '',
        isConfidential: Boolean(data.isConfidential),
      };

      if (data.verificationStatus === 'superseded') {
        res.json({
          valid: false,
          ...baseMeta,
          verificationStatus: 'superseded',
          revocationStatus: 'active',
          supersededByToken: data.supersededByToken || '',
        });
        return;
      }

      const isRevoked = data.revocationStatus === 'revoked' || data.verificationStatus === 'revoked';
      if (isRevoked) {
        res.json({
          valid: false,
          ...baseMeta,
          verificationStatus: 'revoked',
          revocationStatus: 'revoked',
          revokedAt: data.revokedAt || '',
          revocationReason: data.isConfidential ? 'Revoked by LHSE Executive Authority' : data.revocationReason || '',
        });
        return;
      }

      const isIssued = data.verificationStatus === 'valid' && Boolean(data.issuedSnapshotId || data.registryCode);
      if (!isIssued) {
        res.json({
          valid: false,
          ...baseMeta,
          verificationStatus: 'not_officially_issued',
          revocationStatus: 'active',
        });
        return;
      }

      // Constant-time cryptographic proof verification when proof metadata is bound
      if (data.contentDigest && data.signatureHash && data.signerUid && data.signedAt) {
        const snapshotId = String(data.issuedSnapshotId || data.signedSnapshotId || '');
        const documentId = String(data.documentId || '');
        if (snapshotId && documentId) {
          const check = verifyHmacIntegrityProof({
            snapshotId,
            documentId,
            contentDigest: String(data.contentDigest),
            signatureHash: String(data.signatureHash),
            signerUid: String(data.signerUid),
            signedAt: String(data.signedAt),
            signingKeyId: String(data.signingKeyId || 'default'),
          });
          if (!check.valid) {
            res.json({
              valid: false,
              ...baseMeta,
              verificationStatus: 'integrity_check_failed',
              revocationStatus: 'active',
              error: 'Cryptographic integrity proof verification failed.',
            });
            return;
          }
        }
      }

      res.json({
        valid: true,
        ...baseMeta,
        verificationStatus: 'valid',
        revocationStatus: 'active',
      });
    } catch (error) {
      next(error);
    }
  });

  /**
   * Server-Authoritative Admin Governance Endpoints (/api/admin/*)
   */
  app.put('/api/admin/org-settings', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = orgSettingsSchema.parse(req.body);
      const actorUid = req.user!.uid;
      const actorName = req.user!.name || req.user!.email || 'Admin';
      const idToken = req.idToken!;

      const writes: CommitWriteItem[] = [
        {
          docPath: `orgSettings/${parsed.id}`,
          fields: {
            ...parsed,
            updatedBy: actorUid,
          },
          serverTimestampFields: ['updatedAt'],
        },
        writeAdminAuditLog('UPDATE_ORG_SETTINGS', `orgSettings/${parsed.id}`, actorUid, actorName, `Updated org numbering (${parsed.docNumberFormat}) & policies`),
      ];
      const result = await commitFirestoreWritesRest(writes, idToken);
      if (!result.ok) {
        res.status(result.status === 403 ? 403 : 500).json({ error: result.errorText || 'Failed to save org settings.' });
        return;
      }
      res.json({ ok: true, settings: parsed });
    } catch (error) {
      next(error);
    }
  });

  app.put('/api/admin/workflow-config', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = workflowConfigSchema.parse(req.body);
      const actorUid = req.user!.uid;
      const actorName = req.user!.name || req.user!.email || 'Admin';
      const writes: CommitWriteItem[] = [
        {
          docPath: `workflowConfigs/${parsed.id}`,
          fields: { ...parsed, updatedBy: actorUid },
          serverTimestampFields: ['updatedAt'],
        },
        writeAdminAuditLog('UPDATE_WORKFLOW_CONFIG', `workflowConfigs/${parsed.id}`, actorUid, actorName, `allowSelfReview=${parsed.allowSelfReview}, requireReviewer=${parsed.requireReviewerBeforeExecutive}`),
      ];
      const result = await commitFirestoreWritesRest(writes, req.idToken!);
      if (!result.ok) {
        res.status(result.status === 403 ? 403 : 500).json({ error: result.errorText || 'Failed to save workflow config.' });
        return;
      }
      res.json({ ok: true, config: parsed });
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/admin/users/:uid/role', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const uid = String(req.params.uid || '').trim();
      if (!validIdRegex.test(uid)) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      const parsed = userRoleUpdateSchema.parse(req.body);
      const actorUid = req.user!.uid;
      const actorName = req.user!.name || req.user!.email || 'Admin';
      const writes: CommitWriteItem[] = [
        {
          docPath: `users/${uid}`,
          fields: { role: parsed.role, active: parsed.active },
          updateMaskFields: ['role', 'active'],
          serverTimestampFields: ['updatedAt'],
        },
        {
          docPath: `userDirectory/${uid}`,
          fields: { role: parsed.role, active: parsed.active },
          updateMaskFields: ['role', 'active'],
          serverTimestampFields: ['updatedAt'],
        },
        writeAdminAuditLog('UPDATE_USER_RBAC', `users/${uid}`, actorUid, actorName, `Assigned role=${parsed.role}, active=${parsed.active}`),
      ];
      const result = await commitFirestoreWritesRest(writes, req.idToken!);
      if (!result.ok) {
        res.status(result.status === 403 ? 403 : 500).json({ error: result.errorText || 'Failed to update user role.' });
        return;
      }
      res.json({ ok: true, uid, role: parsed.role, active: parsed.active });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/admin/departments', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = departmentSchema.parse(req.body);
      const code = parsed.code.trim().toUpperCase();
      const id = parsed.id || `dept_${code.toLowerCase()}_${Date.now().toString(36)}`;
      const actorUid = req.user!.uid;
      const actorName = req.user!.name || req.user!.email || 'Admin';
      const writes: CommitWriteItem[] = [
        {
          docPath: `departments/${id}`,
          fields: {
            id,
            code,
            nameLo: parsed.nameLo,
            nameEn: parsed.nameEn,
            headUid: parsed.headUid || '',
            headName: parsed.headName || '',
            active: parsed.active,
          },
          serverTimestampFields: ['updatedAt'],
        },
        writeAdminAuditLog('SAVE_DEPARTMENT', `departments/${id}`, actorUid, actorName, `Saved department ${code}`),
      ];
      const result = await commitFirestoreWritesRest(writes, req.idToken!);
      if (!result.ok) {
        res.status(500).json({ error: result.errorText || 'Failed to save department.' });
        return;
      }
      res.json({ ok: true, id });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/admin/departments/:id', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!validIdRegex.test(id)) {
        res.status(400).json({ error: 'Invalid department ID.' });
        return;
      }
      const writes: CommitWriteItem[] = [
        { docPath: `departments/${id}`, deleteDoc: true },
        writeAdminAuditLog('DELETE_DEPARTMENT', `departments/${id}`, req.user!.uid, req.user!.email, `Deleted department ${id}`),
      ];
      const result = await commitFirestoreWritesRest(writes, req.idToken!);
      if (!result.ok) {
        res.status(500).json({ error: result.errorText || 'Failed to delete department.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/admin/divisions', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const items = await listFirestoreCollectionRest('divisions', req.idToken!, 100);
      res.json({ divisions: items.map((i) => i.data) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/admin/divisions', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = divisionSchema.parse(req.body);
      const code = parsed.code.trim().toUpperCase();
      const id = parsed.id || `div_${code.toLowerCase()}_${Date.now().toString(36)}`;
      const writes: CommitWriteItem[] = [
        {
          docPath: `divisions/${id}`,
          fields: {
            id,
            code,
            departmentId: parsed.departmentId,
            nameLo: parsed.nameLo,
            nameEn: parsed.nameEn,
            active: parsed.active,
            updatedBy: req.user!.uid,
          },
          serverTimestampFields: ['updatedAt'],
        },
        writeAdminAuditLog('SAVE_DIVISION', `divisions/${id}`, req.user!.uid, req.user!.email, `Saved division ${code}`),
      ];
      const result = await commitFirestoreWritesRest(writes, req.idToken!);
      if (!result.ok) {
        res.status(500).json({ error: result.errorText || 'Failed to save division.' });
        return;
      }
      res.json({ ok: true, id });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/admin/divisions/:id', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!validIdRegex.test(id)) {
        res.status(400).json({ error: 'Invalid division ID.' });
        return;
      }
      const result = await commitFirestoreWritesRest([{ docPath: `divisions/${id}`, deleteDoc: true }], req.idToken!);
      if (!result.ok) {
        res.status(500).json({ error: result.errorText || 'Failed to delete division.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/admin/positions', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const items = await listFirestoreCollectionRest('positions', req.idToken!, 100);
      res.json({ positions: items.map((i) => i.data) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/admin/positions', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = positionSchema.parse(req.body);
      const code = parsed.code.trim().toUpperCase();
      const id = parsed.id || `pos_${code.toLowerCase()}_${Date.now().toString(36)}`;
      const writes: CommitWriteItem[] = [
        {
          docPath: `positions/${id}`,
          fields: {
            id,
            code,
            titleLo: parsed.titleLo,
            titleEn: parsed.titleEn,
            level: parsed.level,
            active: parsed.active,
            updatedBy: req.user!.uid,
          },
          serverTimestampFields: ['updatedAt'],
        },
        writeAdminAuditLog('SAVE_POSITION', `positions/${id}`, req.user!.uid, req.user!.email, `Saved position ${code}`),
      ];
      const result = await commitFirestoreWritesRest(writes, req.idToken!);
      if (!result.ok) {
        res.status(500).json({ error: result.errorText || 'Failed to save position.' });
        return;
      }
      res.json({ ok: true, id });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/admin/positions/:id', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!validIdRegex.test(id)) {
        res.status(400).json({ error: 'Invalid position ID.' });
        return;
      }
      const result = await commitFirestoreWritesRest([{ docPath: `positions/${id}`, deleteDoc: true }], req.idToken!);
      if (!result.ok) {
        res.status(500).json({ error: result.errorText || 'Failed to delete position.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/admin/employees', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const items = await listFirestoreCollectionRest('employees', req.idToken!, 200);
      res.json({ employees: items.map((i) => i.data) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/admin/employees/import', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = employeeImportSchema.parse(req.body);
      const deduped = new Map<string, (typeof parsed.employees)[number]>();
      for (const emp of parsed.employees) {
        const cleanCode = emp.employeeCode.replace(/[^a-zA-Z0-9_-]/g, '_');
        deduped.set(cleanCode, emp);
      }

      const writes: CommitWriteItem[] = [];
      for (const [code, emp] of deduped.entries()) {
        writes.push({
          docPath: `employees/${code}`,
          fields: {
            id: code,
            employeeCode: emp.employeeCode,
            fullNameLo: emp.fullNameLo,
            fullNameEn: emp.fullNameEn || emp.fullNameLo,
            email: emp.email.toLowerCase(),
            departmentCode: emp.departmentCode.toUpperCase(),
            divisionCode: emp.divisionCode || '',
            positionTitle: emp.positionTitle,
            defaultRole: emp.defaultRole,
            active: emp.active,
            updatedBy: req.user!.uid,
          },
          serverTimestampFields: ['updatedAt'],
        });
      }
      writes.push(
        writeAdminAuditLog(
          'IMPORT_EMPLOYEES',
          'employees',
          req.user!.uid,
          req.user!.email,
          `Imported/updated ${deduped.size} master employee records`
        )
      );

      const result = await commitFirestoreWritesRest(writes, req.idToken!);
      if (!result.ok) {
        res.status(500).json({ error: result.errorText || 'Failed to import employee directory.' });
        return;
      }
      res.json({ ok: true, importedCount: deduped.size });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/admin/stamps', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = stampSchema.parse(req.body);
      const id = parsed.id || `stamp_${Date.now().toString(36)}`;
      const writes: CommitWriteItem[] = [
        {
          docPath: `stamps/${id}`,
          fields: {
            id,
            nameLo: parsed.nameLo,
            nameEn: parsed.nameEn,
            departmentId: parsed.departmentId,
            stampTextLo: parsed.stampTextLo,
            stampTextEn: parsed.stampTextEn,
            colorHex: parsed.colorHex,
            active: parsed.active,
            updatedBy: req.user!.uid,
          },
          serverTimestampFields: ['updatedAt'],
        },
        writeAdminAuditLog('SAVE_STAMP', `stamps/${id}`, req.user!.uid, req.user!.email, `Saved digital stamp ${parsed.nameEn}`),
      ];
      const result = await commitFirestoreWritesRest(writes, req.idToken!);
      if (!result.ok) {
        res.status(500).json({ error: result.errorText || 'Failed to save digital stamp.' });
        return;
      }
      res.json({ ok: true, id });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/admin/stamps/:id', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!validIdRegex.test(id)) {
        res.status(400).json({ error: 'Invalid stamp ID.' });
        return;
      }
      const writes: CommitWriteItem[] = [
        { docPath: `stamps/${id}`, deleteDoc: true },
        writeAdminAuditLog('DELETE_STAMP', `stamps/${id}`, req.user!.uid, req.user!.email, `Deleted digital stamp ${id}`),
      ];
      const result = await commitFirestoreWritesRest(writes, req.idToken!);
      if (!result.ok) {
        res.status(500).json({ error: result.errorText || 'Failed to delete digital stamp.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/admin/audit-logs', requireAuth, requireAdminRole, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const items = await listFirestoreCollectionRest('adminAuditLogs', req.idToken!, 100);
      res.json({ logs: items.map((i) => i.data) });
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
    console.log(`LHSE Smart Document AI V3.0 server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
