export type UserRole = 'staff' | 'reviewer' | 'executive' | 'admin';

export type AppLanguage = 'lo' | 'en';

export type ThemeMode = 'light' | 'dark';

export type DocumentType =
  | 'official_letter'
  | 'proposal'
  | 'memo'
  | 'decision'
  | 'report'
  | 'contract';

export type DocumentLanguage = 'lo' | 'en' | 'bilingual';

export type DocumentStatus =
  | 'draft'
  | 'pending_review'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'registered'
  | 'archived';

export type DocumentPriority = 'normal' | 'urgent' | 'confidential';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  department: string;
  position: string;
  preferredLanguage: AppLanguage;
  themeMode: ThemeMode;
  accentColor: string;
  photoUrl: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserDirectoryEntry {
  uid: string;
  displayName: string;
  role: UserRole;
  department: string;
  position: string;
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
  recipient: string;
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
  signedAt: string;
  registryCode: string;
  qrVerifyToken: string;
  tags: string[];
  aiAssisted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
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
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  documentId: string;
  docTitle: string;
  type: 'review_requested' | 'approval_requested' | 'approved' | 'rejected' | 'registered';
  messageLo: string;
  messageEn: string;
  read: boolean;
  createdAt?: unknown;
}

export interface OrgSettings {
  id: string;
  defaultAiModel: string;
  defaultLanguage: AppLanguage;
  docNumberPrefix: string;
  fiscalYear: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export const LHSE_DEPARTMENTS = [
  { id: 'exec', lo: 'ຫ້ອງການບໍລິຫານ ແລະ ການເງິນ', en: 'Administration & Finance Office' },
  { id: 'invest', lo: 'ພະແນກການລົງທຶນ ແລະ ໂຄງການພະລັງງານ', en: 'Energy Investment & Projects Dept.' },
  { id: 'legal', lo: 'ພະແນກກົດໝາຍ ແລະ ການກຳກັບດູແລ', en: 'Legal & Corporate Governance Dept.' },
  { id: 'tech', lo: 'ພະແນກເຕັກນິກ ແລະ ວິສະວະກຳ', en: 'Technical & Engineering Dept.' },
  { id: 'audit', lo: 'ພະແນກກວດກາພາຍໃນ', en: 'Internal Audit Dept.' },
  { id: 'it', lo: 'ພະແນກເຕັກໂນໂລຊີຂໍ້ມູນຂ່າວສານ', en: 'Information Technology Dept.' },
] as const;

export const ACCENT_PRESETS = [
  { id: 'emerald', nameLo: 'ສີຂຽວ LHSE (ມາດຕະຖານ)', nameEn: 'LHSE Emerald', primary: '#087C60', dark: '#075E48', light: '#E0F4EB' },
  { id: 'teal', nameLo: 'ສີຂຽວອົມຟ້າ', nameEn: 'Deep Teal', primary: '#0F766E', dark: '#115E59', light: '#CCFBF1' },
  { id: 'jade', nameLo: 'ສີຂຽວມໍລະກົດ', nameEn: 'Forest Jade', primary: '#15803D', dark: '#166534', light: '#DCFCE7' },
  { id: 'slate', nameLo: 'ສີນ້ຳເງິນທາງການ', nameEn: 'Executive Slate', primary: '#1E40AF', dark: '#1E3A8A', light: '#DBEAFE' },
] as const;
