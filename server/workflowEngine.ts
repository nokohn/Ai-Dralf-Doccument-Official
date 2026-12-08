import {
  canExecuteTransition,
  type DocumentStatus,
  type WorkflowTransitionRule,
} from '../src/config/workflowMatrix.ts';
import {
  type CommitWriteItem,
  commitFirestoreWritesRest,
  getFirestoreDocRest,
} from './firestoreRest.ts';
import { hashIdempotencyKey } from './security.ts';

export interface StoredDocumentRecord {
  id: string;
  docNumber: string;
  title: string;
  titleEn?: string;
  docType: string;
  language?: string;
  department: string;
  departmentId?: string;
  recipient?: string;
  references?: string;
  contentHtml: string;
  summary?: string;
  status: DocumentStatus;
  priority: 'normal' | 'urgent' | 'confidential';
  ownerId: string;
  ownerName?: string;
  reviewerId: string;
  reviewerName?: string;
  approverId: string;
  approverName?: string;
  qrVerifyToken: string;
  registryCode: string;
  signedAt: string;
  signedByUid?: string;
  signedByName?: string;
  signatureHash: string;
  signingKeyId?: string;
  latestSignedSnapshotId?: string;
  latestIssuedSnapshotId?: string;
  issuedAt?: string;
  version?: number;
}

export interface WorkflowPolicyConfig {
  requireReviewerBeforeExecutive: boolean;
  requireExecutiveConsentForProof: boolean;
  autoAssignRegistryOnIssue: boolean;
  allowSelfReview: boolean;
}

export const DEFAULT_WORKFLOW_POLICY: WorkflowPolicyConfig = {
  requireReviewerBeforeExecutive: true,
  requireExecutiveConsentForProof: true,
  autoAssignRegistryOnIssue: true,
  allowSelfReview: false,
};

export async function loadWorkflowPolicy(idToken: string): Promise<WorkflowPolicyConfig> {
  const cfg = await getFirestoreDocRest<Partial<WorkflowPolicyConfig>>('workflowConfigs/default', idToken).catch(
    () => null
  );
  if (!cfg?.data) return DEFAULT_WORKFLOW_POLICY;
  return {
    requireReviewerBeforeExecutive: cfg.data.requireReviewerBeforeExecutive ?? true,
    requireExecutiveConsentForProof: cfg.data.requireExecutiveConsentForProof ?? true,
    autoAssignRegistryOnIssue: cfg.data.autoAssignRegistryOnIssue ?? true,
    allowSelfReview: cfg.data.allowSelfReview ?? false,
  };
}

export function evaluateWorkflowPolicy(params: {
  rule: WorkflowTransitionRule;
  actorUid: string;
  actorRole: 'staff' | 'reviewer' | 'executive' | 'admin';
  docOwnerId: string;
  policy: WorkflowPolicyConfig;
  comment?: string;
}): { allowed: boolean; statusCode?: number; reason?: string } {
  const { rule, actorUid, actorRole, docOwnerId, policy, comment } = params;

  if (rule.requiresComment && (!comment || comment.trim().length < 3)) {
    return {
      allowed: false,
      statusCode: 400,
      reason: `A comment of at least 3 characters is required for transition to "${rule.to}".`,
    };
  }

  const isReviewOrApprovalStep =
    (rule.from === 'submitted' ||
      rule.from === 'pending_review' ||
      rule.from === 'pending_approval' ||
      rule.from === 'approved' ||
      rule.from === 'pending_signature') &&
    (rule.to === 'pending_approval' ||
      rule.to === 'approved' ||
      rule.to === 'pending_signature' ||
      rule.to === 'signed');

  if (!policy.allowSelfReview && isReviewOrApprovalStep && actorUid === docOwnerId && actorRole !== 'admin') {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'Self-review and self-approval are disabled by LHSE workflow policy.',
    };
  }

  if (policy.requireReviewerBeforeExecutive && rule.from === 'draft' && rule.to === 'pending_approval') {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'Organization policy requires reviewer verification before executive approval.',
    };
  }

  return { allowed: true };
}

export interface ExecuteTransitionInput {
  documentId: string;
  toStatus: DocumentStatus;
  actorUid: string;
  actorRole: 'staff' | 'reviewer' | 'executive' | 'admin';
  actorName: string;
  idToken: string;
  comment?: string;
  reviewerId?: string;
  reviewerName?: string;
  approverId?: string;
  approverName?: string;
  expectedVersion?: number;
  idempotencyKey?: string;
}

export interface ExecuteTransitionResult {
  idempotentReplay?: boolean;
  documentId: string;
  fromStatus: DocumentStatus;
  toStatus: DocumentStatus;
  version: number;
  reviewerId: string;
  reviewerName: string;
  approverId: string;
  approverName: string;
}

function mapStatusToNotifType(status: DocumentStatus): string {
  switch (status) {
    case 'submitted':
    case 'pending_review':
      return 'review_requested';
    case 'pending_approval':
      return 'approval_requested';
    case 'pending_signature':
      return 'signature_requested';
    case 'approved':
      return 'approved';
    case 'signed':
      return 'signed';
    case 'returned_for_revision':
      return 'returned_for_revision';
    case 'rejected':
      return 'rejected';
    case 'registered':
      return 'registered';
    case 'issued':
      return 'issued';
    case 'revoked':
      return 'revoked';
    default:
      return 'registered';
  }
}

export async function executeServerWorkflowTransition(
  input: ExecuteTransitionInput
): Promise<ExecuteTransitionResult> {
  const { documentId, toStatus, actorUid, actorRole, actorName, idToken } = input;

  if (toStatus === 'signed' || toStatus === 'registered' || toStatus === 'issued' || toStatus === 'revoked') {
    const err = new Error(
      `Transition to "${toStatus}" must use its dedicated cryptographic or registry endpoint.`
    );
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  let idemDocPath: string | null = null;
  if (input.idempotencyKey) {
    const idemId = hashIdempotencyKey(`transition:${documentId}:${toStatus}`, actorUid, input.idempotencyKey);
    idemDocPath = `idempotencyKeys/${idemId}`;
    const existingIdem = await getFirestoreDocRest<{ result?: ExecuteTransitionResult }>(idemDocPath, idToken).catch(
      () => null
    );
    if (existingIdem?.data?.result) {
      return { ...existingIdem.data.result, idempotentReplay: true };
    }
  }

  const [docSnap, policy] = await Promise.all([
    getFirestoreDocRest<StoredDocumentRecord>(`documents/${documentId}`, idToken),
    loadWorkflowPolicy(idToken),
  ]);

  if (!docSnap) {
    const err = new Error('Document not found.');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }

  const docData = docSnap.data;
  const currentVersion = Number(docData.version || 1);
  if (input.expectedVersion !== undefined && input.expectedVersion !== currentVersion) {
    const err = new Error(
      `Version conflict: document was updated to v${currentVersion}. Reload before transitioning.`
    );
    (err as Error & { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const matrixCheck = canExecuteTransition({
    from: docData.status,
    to: toStatus,
    actorUid,
    actorRole,
    docOwnerId: docData.ownerId,
    assignedReviewerId: docData.reviewerId,
    assignedApproverId: docData.approverId,
  });

  if (!matrixCheck.allowed || !matrixCheck.rule) {
    const err = new Error(matrixCheck.reason || 'Workflow transition is not permitted.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }

  const policyCheck = evaluateWorkflowPolicy({
    rule: matrixCheck.rule,
    actorUid,
    actorRole,
    docOwnerId: docData.ownerId,
    policy,
    comment: input.comment,
  });
  if (!policyCheck.allowed) {
    const err = new Error(policyCheck.reason || 'Blocked by workflow policy.');
    (err as Error & { statusCode?: number }).statusCode = policyCheck.statusCode || 403;
    throw err;
  }

  const nextVersion = currentVersion + 1;
  const nextReviewerId = (input.reviewerId !== undefined ? input.reviewerId : docData.reviewerId || '').slice(0, 128);
  const nextReviewerName = (input.reviewerName !== undefined ? input.reviewerName : docData.reviewerName || '').slice(0, 120);
  const nextApproverId = (input.approverId !== undefined ? input.approverId : docData.approverId || '').slice(0, 128);
  const nextApproverName = (input.approverName !== undefined ? input.approverName : docData.approverName || '').slice(0, 120);

  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const commentText = (input.comment || matrixCheck.rule.labelEn).slice(0, 1000);

  const writes: CommitWriteItem[] = [
    {
      docPath: `documents/${documentId}`,
      fields: {
        status: toStatus,
        reviewerId: nextReviewerId,
        reviewerName: nextReviewerName,
        approverId: nextApproverId,
        approverName: nextApproverName,
        version: nextVersion,
      },
      updateMaskFields: ['status', 'reviewerId', 'reviewerName', 'approverId', 'approverName', 'version'],
      serverTimestampFields: ['updatedAt'],
      precondition: { updateTime: docSnap.updateTime },
    },
    {
      docPath: `documents/${documentId}/auditLogs/${logId}`,
      fields: {
        id: logId,
        documentId,
        action: matrixCheck.rule.action,
        actorId: actorUid,
        actorName,
        fromStatus: docData.status,
        toStatus,
        comment: commentText,
      },
      serverTimestampFields: ['createdAt'],
      precondition: { exists: false },
    },
  ];

  // Determine notification recipient
  let recipientId = docData.ownerId;
  if (toStatus === 'submitted' || toStatus === 'pending_review') {
    recipientId = nextReviewerId || docData.ownerId;
  } else if (toStatus === 'pending_approval' || toStatus === 'pending_signature') {
    recipientId = nextApproverId || docData.ownerId;
  }

  if (recipientId && recipientId !== actorUid) {
    const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    writes.push({
      docPath: `notifications/${notifId}`,
      fields: {
        id: notifId,
        recipientId,
        documentId,
        docTitle: docData.title,
        type: mapStatusToNotifType(toStatus),
        dedupeKey: `${toStatus}:${documentId}:v${nextVersion}`,
        messageLo: `${matrixCheck.rule.labelLo}: ${docData.title}`,
        messageEn: `${matrixCheck.rule.labelEn}: ${docData.title}`,
        read: false,
      },
      serverTimestampFields: ['createdAt'],
      precondition: { exists: false },
    });
  }

  const result: ExecuteTransitionResult = {
    documentId,
    fromStatus: docData.status,
    toStatus,
    version: nextVersion,
    reviewerId: nextReviewerId,
    reviewerName: nextReviewerName,
    approverId: nextApproverId,
    approverName: nextApproverName,
  };

  if (idemDocPath) {
    const idemId = idemDocPath.split('/')[1];
    writes.push({
      docPath: idemDocPath,
      fields: {
        id: idemId,
        actorUid,
        scope: `transition:${documentId}:${toStatus}`,
        result,
      },
      serverTimestampFields: ['createdAt'],
      precondition: { exists: false },
    });
  }

  const commitRes = await commitFirestoreWritesRest(writes, idToken);
  if (!commitRes.ok) {
    const err = new Error(
      commitRes.status === 409
        ? 'Concurrent document modification detected. Please reload.'
        : `Transition commit failed (${commitRes.status}): ${commitRes.errorText || 'unknown error'}`
    );
    (err as Error & { statusCode?: number }).statusCode =
      commitRes.status === 409 ? 409 : commitRes.status === 403 ? 403 : 500;
    throw err;
  }

  return result;
}
