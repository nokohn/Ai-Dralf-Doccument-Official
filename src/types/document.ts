export type { DocumentType, DocumentCategory, DocumentTypeDefinition } from '../config/documentTypes';
export type { DocumentStatus, WorkflowTransitionRule } from '../config/workflowMatrix';

import type { DocumentType } from '../config/documentTypes';
import type { DocumentStatus } from '../config/workflowMatrix';

export type UserRole = 'staff' | 'reviewer' | 'executive' | 'admin';

export type AppLanguage = 'lo' | 'en';

export type ThemeMode = 'light' | 'dark';

export type DocumentLanguage = 'lo' | 'en' | 'bilingual';

export type DocumentPriority = 'normal' | 'urgent' | 'confidential';

export type IntegrityProofType = 'HMAC-SHA256-INTEGRITY-PROOF';

export type VerificationStatus =
  | 'valid'
  | 'revoked'
  | 'superseded'
  | 'pending'
  | 'not_officially_issued'
  | 'integrity_check_failed'
  | 'not_found';

export interface A4MarginConfig {
  topMm: number;
  rightMm: number;
  bottomMm: number;
  leftMm: number;
}

export const DEFAULT_A4_MARGINS: A4MarginConfig = {
  topMm: 25,
  rightMm: 20,
  bottomMm: 30,
  leftMm: 20,
};

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  department: string;
  departmentId?: string;
  position: string;
  preferredLanguage: AppLanguage;
  themeMode: ThemeMode;
  accentColor: string;
  photoUrl: string;
  active?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserDirectoryEntry {
  uid: string;
  displayName: string;
  role: UserRole;
  department: string;
  departmentId?: string;
  position: string;
  active?: boolean;
  updatedAt?: unknown;
}

export interface OfficialDocument {
  id: string;
  docNumber: string;
  title: string;
  titleEn: string;
  docType: DocumentType;
  language: DocumentLanguage;
  department: string;
  departmentId?: string;
  recipient: string;
  references?: string;
  contentHtml: string;
  summary: string;
  status: DocumentStatus;
  priority: DocumentPriority;
  ownerId: string;
  ownerName: string;
  reviewerId: string;
  reviewerName: string;
  approverId: string;
  approverName: string;
  signatureHash: string;
  integrityProofType?: IntegrityProofType | '';
  signingKeyId?: string;
  latestSignedSnapshotId?: string;
  latestIssuedSnapshotId?: string;
  signedAt: string;
  signedByUid?: string;
  signedByName?: string;
  signingConsentAt?: string;
  registryCode: string;
  qrVerifyToken: string;
  issuedAt?: string;
  revokedAt?: string;
  revocationReason?: string;
  retentionYears?: number;
  dueDate?: string;
  relatedDocumentIds?: string[];
  templateId?: string;
  templateVersion?: number;
  version?: number;
  confidentialAiApproved?: boolean;
  marginConfig?: A4MarginConfig;
  tags: string[];
  aiAssisted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ImmutableDocumentSnapshot {
  id: string;
  snapshotType: 'signed' | 'issued';
  documentId: string;
  docNumber: string;
  registryCode: string;
  title: string;
  titleEn: string;
  docType: DocumentType;
  language: DocumentLanguage;
  department: string;
  recipient: string;
  references: string;
  contentHtml: string;
  summary: string;
  version: number;
  signerUid: string;
  signerName: string;
  signedAt: string;
  signingConsentAt?: string;
  issuedAt?: string;
  issuedByUid?: string;
  issuedByName?: string;
  signingKeyId: string;
  contentDigest: string;
  signatureHash: string;
  integrityProofType: IntegrityProofType;
  qrVerifyToken: string;
  createdAt?: unknown;
}

export interface DocumentAuditLog {
  id: string;
  documentId: string;
  action: string;
  actorId: string;
  actorName: string;
  fromStatus: string;
  toStatus: string;
  comment: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt?: unknown;
}

export interface DocumentAttachment {
  id: string;
  documentId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  checksum: string;
  uploadedBy: string;
  createdAt?: unknown;
}

export interface DocumentRevision {
  id: string;
  documentId: string;
  version: number;
  title: string;
  contentHtml: string;
  savedByUid: string;
  savedByName: string;
  summary: string;
  createdAt?: unknown;
}

export interface DocumentTemplate {
  id: string;
  nameLo: string;
  nameEn: string;
  docType: DocumentType;
  department: string;
  defaultRecipient: string;
  structureHtml: string;
  descriptionLo: string;
  descriptionEn: string;
  placeholders?: string[];
  requiredFields?: string[];
  version?: number;
  published?: boolean;
  archived?: boolean;
  isSample?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type NotificationEventType =
  | 'review_requested'
  | 'approval_requested'
  | 'signature_requested'
  | 'approved'
  | 'signed'
  | 'returned_for_revision'
  | 'rejected'
  | 'registered'
  | 'issued'
  | 'revoked'
  | 'deadline_reminder';

export interface NotificationItem {
  id: string;
  recipientId: string;
  documentId: string;
  docTitle: string;
  type: NotificationEventType;
  dedupeKey?: string;
  messageLo: string;
  messageEn: string;
  read: boolean;
  createdAt?: unknown;
}

export interface OrgSettings {
  id: string;
  orgNameLo?: string;
  orgNameEn?: string;
  orgShortCode?: string;
  defaultAiModel: string;
  defaultLanguage: AppLanguage;
  docNumberPrefix: string;
  docNumberFormat?: string;
  fiscalYear: string;
  allowConfidentialAi?: boolean;
  defaultRetentionYears?: number;
  backupScheduleNotes?: string;
  defaultMargins?: A4MarginConfig;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface DepartmentRecord {
  id: string;
  code: string;
  nameLo: string;
  nameEn: string;
  headUid?: string;
  headName?: string;
  active: boolean;
  updatedAt?: unknown;
}

export interface DivisionRecord {
  id: string;
  code: string;
  departmentId: string;
  nameLo: string;
  nameEn: string;
  active: boolean;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface PositionRecord {
  id: string;
  code: string;
  titleLo: string;
  titleEn: string;
  level: 'staff' | 'supervisor' | 'manager' | 'executive';
  active: boolean;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface EmployeeDirectoryRecord {
  id: string;
  employeeCode: string;
  fullNameLo: string;
  fullNameEn: string;
  email: string;
  departmentCode: string;
  divisionCode?: string;
  positionTitle: string;
  defaultRole: UserRole;
  active: boolean;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface DigitalStampRecord {
  id: string;
  nameLo: string;
  nameEn: string;
  departmentId: string;
  stampTextLo: string;
  stampTextEn: string;
  colorHex: string;
  active: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface WorkflowConfigRecord {
  id: string;
  nameLo: string;
  nameEn: string;
  requireReviewerBeforeExecutive: boolean;
  requireExecutiveConsentForProof: boolean;
  autoAssignRegistryOnIssue: boolean;
  allowSelfReview: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface PublicVerificationRecord {
  token: string;
  documentId?: string;
  signedSnapshotId?: string;
  issuedSnapshotId?: string;
  docNumber: string;
  registryCode: string;
  issuingOrg: string;
  department: string;
  docType: DocumentType;
  issueDate: string;
  signedAt: string;
  verificationStatus: 'valid' | 'revoked' | 'pending' | 'superseded';
  revocationStatus: 'active' | 'revoked';
  revokedAt?: string;
  revocationReason?: string;
  supersededByToken?: string;
  signingKeyId?: string;
  contentDigest?: string;
  signatureHash?: string;
  signerUid?: string;
  integrityProofType: IntegrityProofType;
  isConfidential: boolean;
  updatedAt?: unknown;
}

export const LHSE_DEPARTMENTS = [
  { id: 'EXEC', lo: 'ຫ້ອງການບໍລິຫານ ແລະ ການເງິນ', en: 'Administration & Finance Office' },
  { id: 'INV', lo: 'ພະແນກການລົງທຶນ ແລະ ໂຄງການພະລັງງານ', en: 'Energy Investment & Projects Dept.' },
  { id: 'LEG', lo: 'ພະແນກກົດໝາຍ ແລະ ການກຳກັບດູແລ', en: 'Legal & Corporate Governance Dept.' },
  { id: 'TEC', lo: 'ພະແນກເຕັກນິກ ແລະ ວິສະວະກຳ', en: 'Technical & Engineering Dept.' },
  { id: 'AUD', lo: 'ພະແນກກວດກາພາຍໃນ', en: 'Internal Audit Dept.' },
  { id: 'IT', lo: 'ພະແນກເຕັກໂນໂລຊີຂໍ້ມູນຂ່າວສານ', en: 'Information Technology Dept.' },
] as const;

export const ACCENT_PRESETS = [
  { id: 'emerald', nameLo: 'ສີຂຽວ LHSE (ມາດຕະຖານ)', nameEn: 'LHSE Emerald', primary: '#087C60', dark: '#075E48', light: '#E0F4EB' },
  { id: 'teal', nameLo: 'ສີຂຽວອົມຟ້າ', nameEn: 'Deep Teal', primary: '#0F766E', dark: '#115E59', light: '#CCFBF1' },
  { id: 'jade', nameLo: 'ສີຂຽວມໍລະກົດ', nameEn: 'Forest Jade', primary: '#15803D', dark: '#166534', light: '#DCFCE7' },
  { id: 'slate', nameLo: 'ສີນ້ຳເງິນທາງການ', nameEn: 'Executive Slate', primary: '#1E40AF', dark: '#1E3A8A', light: '#DBEAFE' },
] as const;
