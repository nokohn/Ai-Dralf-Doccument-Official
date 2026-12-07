import type { UserRole } from '../types/document';

export const WORKFLOW_STATUS_IDS = [
  'draft',
  'submitted',
  'pending_review',
  'pending_approval',
  'returned_for_revision',
  'rejected',
  'approved',
  'pending_signature',
  'signed',
  'registered',
  'issued',
  'archived',
  'revoked',
] as const;

export type DocumentStatus = (typeof WORKFLOW_STATUS_IDS)[number];

export const EDITABLE_STATUSES: readonly DocumentStatus[] = [
  'draft',
  'returned_for_revision',
  'rejected',
];

export const IMMUTABLE_STATUSES: readonly DocumentStatus[] = [
  'signed',
  'registered',
  'issued',
  'archived',
  'revoked',
];

export const VERIFIABLE_STATUSES: readonly DocumentStatus[] = [
  'signed',
  'registered',
  'issued',
  'archived',
  'revoked',
];

export interface WorkflowTransitionRule {
  from: DocumentStatus;
  to: DocumentStatus;
  action: string;
  labelLo: string;
  labelEn: string;
  allowedRoles: readonly ('owner' | UserRole)[];
  requiresComment?: boolean;
  requiresSigningConsent?: boolean;
  requiresServerEndpoint?: boolean;
  assignsRegistryNumber?: boolean;
}

export const WORKFLOW_TRANSITIONS: readonly WorkflowTransitionRule[] = [
  {
    from: 'draft',
    to: 'submitted',
    action: 'SUBMIT_DOCUMENT',
    labelLo: 'ຍື່ນສະເໜີເອກະສານ',
    labelEn: 'Submit Document',
    allowedRoles: ['owner', 'admin'],
  },
  {
    from: 'draft',
    to: 'pending_review',
    action: 'SUBMIT_REVIEW',
    labelLo: 'ສົ່ງກວດສອບ',
    labelEn: 'Submit for Review',
    allowedRoles: ['owner', 'admin'],
  },
  {
    from: 'submitted',
    to: 'pending_review',
    action: 'START_REVIEW',
    labelLo: 'ຮັບເຂົ້າກວດສອບ',
    labelEn: 'Start Review',
    allowedRoles: ['reviewer', 'executive', 'admin'],
  },
  {
    from: 'submitted',
    to: 'returned_for_revision',
    action: 'RETURN_REVISION',
    labelLo: 'ສົ່ງກັບແກ້ໄຂ',
    labelEn: 'Return for Revision',
    allowedRoles: ['reviewer', 'executive', 'admin'],
    requiresComment: true,
  },
  {
    from: 'returned_for_revision',
    to: 'pending_review',
    action: 'RESUBMIT_REVIEW',
    labelLo: 'ສົ່ງກວດສອບຄືນໃໝ່',
    labelEn: 'Resubmit for Review',
    allowedRoles: ['owner', 'admin'],
  },
  {
    from: 'rejected',
    to: 'pending_review',
    action: 'RESUBMIT_REVIEW',
    labelLo: 'ສົ່ງກວດສອບຄືນໃໝ່',
    labelEn: 'Resubmit for Review',
    allowedRoles: ['owner', 'admin'],
  },
  {
    from: 'pending_review',
    to: 'pending_approval',
    action: 'FORWARD_APPROVAL',
    labelLo: 'ສົ່ງຂໍອະນຸມັດຜູ້ບໍລິຫານ',
    labelEn: 'Forward for Executive Approval',
    allowedRoles: ['reviewer', 'executive', 'admin'],
  },
  {
    from: 'pending_review',
    to: 'returned_for_revision',
    action: 'RETURN_REVISION',
    labelLo: 'ສົ່ງກັບແກ້ໄຂ',
    labelEn: 'Return for Revision',
    allowedRoles: ['reviewer', 'executive', 'admin'],
    requiresComment: true,
  },
  {
    from: 'pending_review',
    to: 'rejected',
    action: 'REJECT_DOCUMENT',
    labelLo: 'ປະຕິເສດເອກະສານ',
    labelEn: 'Reject Document',
    allowedRoles: ['reviewer', 'executive', 'admin'],
    requiresComment: true,
  },
  {
    from: 'pending_approval',
    to: 'approved',
    action: 'APPROVE_DOCUMENT',
    labelLo: 'ອະນຸມັດເອກະສານ',
    labelEn: 'Approve Document',
    allowedRoles: ['executive', 'admin'],
  },
  {
    from: 'pending_approval',
    to: 'pending_signature',
    action: 'ROUTE_SIGNATURE',
    labelLo: 'ອະນຸມັດ ແລະ ສົ່ງລົງນາມ',
    labelEn: 'Approve & Route for Signature',
    allowedRoles: ['executive', 'admin'],
  },
  {
    from: 'pending_approval',
    to: 'returned_for_revision',
    action: 'RETURN_REVISION',
    labelLo: 'ສົ່ງກັບແກ້ໄຂ',
    labelEn: 'Return for Revision',
    allowedRoles: ['executive', 'admin'],
    requiresComment: true,
  },
  {
    from: 'pending_approval',
    to: 'rejected',
    action: 'REJECT_DOCUMENT',
    labelLo: 'ປະຕິເສດເອກະສານ',
    labelEn: 'Reject Document',
    allowedRoles: ['executive', 'admin'],
    requiresComment: true,
  },
  {
    from: 'approved',
    to: 'pending_signature',
    action: 'REQUEST_SIGNATURE',
    labelLo: 'ຂໍລົງນາມຢັ້ງຢືນຄວາມຖືກຕ້ອງ',
    labelEn: 'Request Integrity Signing',
    allowedRoles: ['reviewer', 'executive', 'admin'],
  },
  {
    from: 'pending_signature',
    to: 'signed',
    action: 'SIGN_INTEGRITY_PROOF',
    labelLo: 'ຢັ້ງຢືນ ແລະ ລົງລາຍເຊັນ HMAC',
    labelEn: 'Confirm & Sign (HMAC Integrity Proof)',
    allowedRoles: ['executive', 'admin'],
    requiresSigningConsent: true,
    requiresServerEndpoint: true,
  },
  {
    from: 'approved',
    to: 'signed',
    action: 'SIGN_INTEGRITY_PROOF',
    labelLo: 'ອະນຸມັດ ແລະ ລົງລາຍເຊັນ HMAC',
    labelEn: 'Sign (HMAC Integrity Proof)',
    allowedRoles: ['executive', 'admin'],
    requiresSigningConsent: true,
    requiresServerEndpoint: true,
  },
  {
    from: 'signed',
    to: 'registered',
    action: 'ASSIGN_REGISTRY',
    labelLo: 'ລົງທະບຽນເລກທີທາງການ',
    labelEn: 'Assign Official Registry Number',
    allowedRoles: ['reviewer', 'executive', 'admin'],
    assignsRegistryNumber: true,
    requiresServerEndpoint: true,
  },
  {
    from: 'approved',
    to: 'registered',
    action: 'ASSIGN_REGISTRY',
    labelLo: 'ລົງທະບຽນເລກທີທາງການ',
    labelEn: 'Assign Official Registry Number',
    allowedRoles: ['reviewer', 'executive', 'admin'],
    assignsRegistryNumber: true,
    requiresServerEndpoint: true,
  },
  {
    from: 'registered',
    to: 'issued',
    action: 'ISSUE_DOCUMENT',
    labelLo: 'ອອກເອກະສານທາງການ & ເປີດໃຊ້ QR',
    labelEn: 'Issue Official Document & Activate QR',
    allowedRoles: ['reviewer', 'executive', 'admin'],
    requiresServerEndpoint: true,
  },
  {
    from: 'issued',
    to: 'archived',
    action: 'ARCHIVE_RECORD',
    labelLo: 'ເກັບມ້ຽນສຳເນົາຖາວອນ',
    labelEn: 'Archive Record',
    allowedRoles: ['reviewer', 'executive', 'admin'],
  },
  {
    from: 'registered',
    to: 'archived',
    action: 'ARCHIVE_RECORD',
    labelLo: 'ເກັບມ້ຽນສຳເນົາຖາວອນ',
    labelEn: 'Archive Record',
    allowedRoles: ['reviewer', 'executive', 'admin'],
  },
  {
    from: 'signed',
    to: 'revoked',
    action: 'REVOKE_DOCUMENT',
    labelLo: 'ຍົກເລີກເອກະສານ',
    labelEn: 'Revoke Document',
    allowedRoles: ['executive', 'admin'],
    requiresComment: true,
    requiresServerEndpoint: true,
  },
  {
    from: 'registered',
    to: 'revoked',
    action: 'REVOKE_DOCUMENT',
    labelLo: 'ຍົກເລີກເອກະສານ',
    labelEn: 'Revoke Document',
    allowedRoles: ['executive', 'admin'],
    requiresComment: true,
    requiresServerEndpoint: true,
  },
  {
    from: 'issued',
    to: 'revoked',
    action: 'REVOKE_DOCUMENT',
    labelLo: 'ຍົກເລີກເອກະສານ',
    labelEn: 'Revoke Document',
    allowedRoles: ['executive', 'admin'],
    requiresComment: true,
    requiresServerEndpoint: true,
  },
];

export function isSupportedWorkflowStatus(status: string): status is DocumentStatus {
  return (WORKFLOW_STATUS_IDS as readonly string[]).includes(status);
}

export function isEditableStatus(status: DocumentStatus): boolean {
  return (EDITABLE_STATUSES as readonly string[]).includes(status);
}

export function isImmutableStatus(status: DocumentStatus): boolean {
  return (IMMUTABLE_STATUSES as readonly string[]).includes(status);
}

export function getTransitionRule(from: DocumentStatus, to: DocumentStatus): WorkflowTransitionRule | null {
  return WORKFLOW_TRANSITIONS.find((rule) => rule.from === from && rule.to === to) || null;
}

export function canExecuteTransition(params: {
  from: DocumentStatus;
  to: DocumentStatus;
  actorUid: string;
  actorRole: UserRole;
  docOwnerId: string;
  assignedReviewerId?: string;
  assignedApproverId?: string;
}): { allowed: boolean; rule: WorkflowTransitionRule | null; reason?: string } {
  const rule = getTransitionRule(params.from, params.to);
  if (!rule) {
    return { allowed: false, rule: null, reason: `Transition from ${params.from} to ${params.to} is not permitted.` };
  }

  if (params.actorRole === 'admin') {
    return { allowed: true, rule };
  }

  const isOwner = params.actorUid === params.docOwnerId;
  const hasRole = rule.allowedRoles.includes(params.actorRole) || (rule.allowedRoles.includes('owner') && isOwner);
  if (!hasRole) {
    return { allowed: false, rule, reason: `Role "${params.actorRole}" cannot transition ${params.from} -> ${params.to}.` };
  }

  if (
    (params.to === 'signed' || params.from === 'pending_signature') &&
    params.assignedApproverId &&
    params.assignedApproverId !== params.actorUid
  ) {
    return {
      allowed: false,
      rule,
      reason: 'Only the assigned executive signatory or an administrator may execute integrity signing.',
    };
  }

  if (
    params.from === 'pending_review' &&
    params.assignedReviewerId &&
    params.assignedReviewerId !== params.actorUid &&
    params.actorRole === 'reviewer'
  ) {
    return {
      allowed: false,
      rule,
      reason: 'Document is assigned to a different reviewer.',
    };
  }

  return { allowed: true, rule };
}

export function getAvailableTransitions(params: {
  status: DocumentStatus;
  actorUid: string;
  actorRole: UserRole;
  docOwnerId: string;
  assignedReviewerId?: string;
  assignedApproverId?: string;
}): WorkflowTransitionRule[] {
  return WORKFLOW_TRANSITIONS.filter(
    (rule) =>
      rule.from === params.status &&
      canExecuteTransition({
        from: params.status,
        to: rule.to,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        docOwnerId: params.docOwnerId,
        assignedReviewerId: params.assignedReviewerId,
        assignedApproverId: params.assignedApproverId,
      }).allowed
  );
}
