import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DOCUMENT_TYPE_IDS } from '../config/documentTypes';
import {
  canExecuteTransition,
  isImmutableStatus,
  type DocumentStatus,
} from '../config/workflowMatrix';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  DepartmentRecord,
  DigitalStampRecord,
  DocumentAttachment,
  DocumentAuditLog,
  DocumentRevision,
  DocumentTemplate,
  NotificationEventType,
  NotificationItem,
  OfficialDocument,
  OrgSettings,
  UserDirectoryEntry,
  UserProfile,
  UserRole,
  WorkflowConfigRecord,
} from '../types/document';

export interface IDocumentRepository {
  listDocuments(uid: string, role: string): Promise<OfficialDocument[]>;
  getDocument(documentId: string): Promise<OfficialDocument | null>;
  createDocument(docData: Omit<OfficialDocument, 'createdAt' | 'updatedAt'>): Promise<void>;
  updateDraftContent(
    documentId: string,
    patch: Pick<
      OfficialDocument,
      | 'title'
      | 'titleEn'
      | 'docType'
      | 'language'
      | 'department'
      | 'departmentId'
      | 'recipient'
      | 'references'
      | 'contentHtml'
      | 'summary'
      | 'priority'
      | 'confidentialAiApproved'
      | 'marginConfig'
      | 'tags'
      | 'aiAssisted'
    >,
    auditContext?: {
      actorId: string;
      actorName: string;
      currentStatus: DocumentStatus;
      expectedVersion?: number;
      action?: string;
      comment?: string;
    }
  ): Promise<number>;
  transitionStatus(
    documentId: string,
    patch: Partial<OfficialDocument> & { status: DocumentStatus },
    audit: Omit<DocumentAuditLog, 'createdAt'>,
    options?: {
      actorRole?: UserRole;
      expectedVersion?: number;
      notification?: Omit<NotificationItem, 'createdAt'>;
    }
  ): Promise<number>;
  deleteDraft(documentId: string): Promise<void>;
  listAuditLogs(documentId: string): Promise<DocumentAuditLog[]>;
  listRevisions(documentId: string): Promise<DocumentRevision[]>;
  listAttachments(documentId: string): Promise<DocumentAttachment[]>;
  addAttachment(attachment: Omit<DocumentAttachment, 'createdAt'>): Promise<void>;
}

function clampString(value: string | undefined | null, maxLen: number): string {
  return (value ?? '').slice(0, maxLen);
}

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'string' || typeof ts === 'number') {
    const ms = new Date(ts).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  return 0;
}

export class FirestoreDocumentRepository implements IDocumentRepository {
  async listDocuments(uid: string, role: string): Promise<OfficialDocument[]> {
    const path = 'documents';
    try {
      const isExecutiveOrAdmin = role === 'executive' || role === 'admin';
      const isReviewer = role === 'reviewer';
      const docsRef = collection(db, path);

      if (isExecutiveOrAdmin) {
        const snap = await getDocs(query(docsRef, orderBy('updatedAt', 'desc'), limit(120)));
        return snap.docs.map((d) => d.data() as OfficialDocument);
      }

      if (isReviewer) {
        const [ownSnap, nonConfSnap, assignedRevSnap] = await Promise.all([
          getDocs(query(docsRef, where('ownerId', '==', uid), limit(60))),
          getDocs(query(docsRef, where('priority', 'in', ['normal', 'urgent']), limit(80))),
          getDocs(query(docsRef, where('reviewerId', '==', uid), limit(40))),
        ]);
        const merged = new Map<string, OfficialDocument>();
        ownSnap.docs.forEach((d) => merged.set(d.id, d.data() as OfficialDocument));
        nonConfSnap.docs.forEach((d) => merged.set(d.id, d.data() as OfficialDocument));
        assignedRevSnap.docs.forEach((d) => merged.set(d.id, d.data() as OfficialDocument));
        return Array.from(merged.values()).sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
      }

      const [ownSnap, publicIssuedSnap] = await Promise.all([
        getDocs(query(docsRef, where('ownerId', '==', uid), limit(60))),
        getDocs(query(docsRef, where('status', 'in', ['registered', 'issued', 'archived']), where('priority', 'in', ['normal', 'urgent']), limit(40))).catch(
          async () => getDocs(query(docsRef, where('status', '==', 'registered'), where('priority', 'in', ['normal', 'urgent']), limit(30)))
        ),
      ]);

      const merged = new Map<string, OfficialDocument>();
      ownSnap.docs.forEach((d) => merged.set(d.id, d.data() as OfficialDocument));
      publicIssuedSnap.docs.forEach((d) => merged.set(d.id, d.data() as OfficialDocument));
      return Array.from(merged.values()).sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async getDocument(documentId: string): Promise<OfficialDocument | null> {
    const path = `documents/${documentId}`;
    try {
      const snap = await getDoc(doc(db, 'documents', documentId));
      return snap.exists() ? (snap.data() as OfficialDocument) : null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  async createDocument(docData: Omit<OfficialDocument, 'createdAt' | 'updatedAt'>): Promise<void> {
    const path = `documents/${docData.id}`;
    try {
      const batch = writeBatch(db);
      const docRef = doc(db, 'documents', docData.id);
      const initialVersion = docData.version || 1;
      const sanitized: Record<string, unknown> = {
        id: clampString(docData.id, 128),
        docNumber: clampString(docData.docNumber, 64),
        title: clampString(docData.title, 300),
        titleEn: clampString(docData.titleEn, 300),
        docType: docData.docType,
        language: docData.language,
        department: clampString(docData.department, 120),
        departmentId: clampString(docData.departmentId, 32),
        recipient: clampString(docData.recipient, 250),
        references: clampString(docData.references, 2000),
        contentHtml: clampString(docData.contentHtml, 120000),
        summary: clampString(docData.summary, 2000),
        status: 'draft',
        priority: docData.priority,
        ownerId: clampString(docData.ownerId, 128),
        ownerName: clampString(docData.ownerName, 120),
        reviewerId: clampString(docData.reviewerId, 128),
        reviewerName: clampString(docData.reviewerName, 120),
        approverId: clampString(docData.approverId, 128),
        approverName: clampString(docData.approverName, 120),
        signatureHash: '',
        integrityProofType: '',
        signedAt: '',
        registryCode: '',
        qrVerifyToken: '',
        version: initialVersion,
        confidentialAiApproved: Boolean(docData.confidentialAiApproved),
        tags: (docData.tags || []).slice(0, 10).map((t) => clampString(t, 40)),
        aiAssisted: Boolean(docData.aiAssisted),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (docData.templateId) {
        sanitized.templateId = clampString(docData.templateId, 128);
        sanitized.templateVersion = Math.max(1, Number(docData.templateVersion || 1));
      }
      if (docData.marginConfig) {
        sanitized.marginConfig = docData.marginConfig;
      }

      batch.set(docRef, sanitized);

      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      batch.set(doc(db, 'documents', docData.id, 'auditLogs', logId), {
        id: logId,
        documentId: clampString(docData.id, 128),
        action: docData.aiAssisted ? 'AI_DRAFT_CREATED' : 'DOCUMENT_CREATED',
        actorId: clampString(docData.ownerId, 128),
        actorName: clampString(docData.ownerName, 120),
        fromStatus: '',
        toStatus: 'draft',
        comment: docData.aiAssisted
          ? 'Created initial official draft using Gemini AI'
          : 'Created new official document draft',
        createdAt: serverTimestamp(),
      });

      const revId = `rev_${initialVersion}_${Date.now()}`;
      batch.set(doc(db, 'documents', docData.id, 'revisions', revId), {
        id: revId,
        documentId: clampString(docData.id, 128),
        version: initialVersion,
        title: clampString(docData.title, 300),
        contentHtml: clampString(docData.contentHtml, 120000),
        savedByUid: clampString(docData.ownerId, 128),
        savedByName: clampString(docData.ownerName, 120),
        summary: docData.aiAssisted ? 'Initial Gemini AI draft' : 'Initial draft',
        createdAt: serverTimestamp(),
      });

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  async updateDraftContent(
    documentId: string,
    patch: Pick<
      OfficialDocument,
      | 'title'
      | 'titleEn'
      | 'docType'
      | 'language'
      | 'department'
      | 'departmentId'
      | 'recipient'
      | 'references'
      | 'contentHtml'
      | 'summary'
      | 'priority'
      | 'confidentialAiApproved'
      | 'marginConfig'
      | 'tags'
      | 'aiAssisted'
    >,
    auditContext?: {
      actorId: string;
      actorName: string;
      currentStatus: DocumentStatus;
      expectedVersion?: number;
      action?: string;
      comment?: string;
    }
  ): Promise<number> {
    const path = `documents/${documentId}`;
    try {
      const nextVersion = await runTransaction(db, async (tx) => {
        const docRef = doc(db, 'documents', documentId);
        const snap = await tx.get(docRef);
        if (!snap.exists()) {
          throw new Error('Document does not exist.');
        }
        const existing = snap.data() as OfficialDocument;
        if (isImmutableStatus(existing.status)) {
          throw new Error(`Document in "${existing.status}" status is locked and cannot be edited.`);
        }
        const currentVersion = Number(existing.version || 1);
        if (
          auditContext?.expectedVersion !== undefined &&
          auditContext.expectedVersion !== currentVersion
        ) {
          throw new Error(
            `Version conflict: document was updated to v${currentVersion}. Please reload before saving.`
          );
        }

        const updatedVersion = currentVersion + 1;
        const updatePayload: Record<string, unknown> = {
          title: clampString(patch.title, 300),
          titleEn: clampString(patch.titleEn, 300),
          docType: patch.docType,
          language: patch.language,
          department: clampString(patch.department, 120),
          departmentId: clampString(patch.departmentId, 32),
          recipient: clampString(patch.recipient, 250),
          references: clampString(patch.references, 2000),
          contentHtml: clampString(patch.contentHtml, 120000),
          summary: clampString(patch.summary, 2000),
          priority: patch.priority,
          confidentialAiApproved: Boolean(patch.confidentialAiApproved),
          version: updatedVersion,
          tags: (patch.tags || []).slice(0, 10).map((t) => clampString(t, 40)),
          aiAssisted: Boolean(patch.aiAssisted),
          updatedAt: serverTimestamp(),
        };
        if (patch.marginConfig) {
          updatePayload.marginConfig = patch.marginConfig;
        }
        tx.update(docRef, updatePayload);

        if (auditContext) {
          const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          tx.set(doc(db, 'documents', documentId, 'auditLogs', logId), {
            id: logId,
            documentId: clampString(documentId, 128),
            action: clampString(auditContext.action || 'EDIT_CONTENT', 64),
            actorId: clampString(auditContext.actorId, 128),
            actorName: clampString(auditContext.actorName, 120),
            fromStatus: clampString(existing.status, 40),
            toStatus: clampString(existing.status, 40),
            comment: clampString(
              auditContext.comment || `Saved revision v${updatedVersion}`,
              1000
            ),
            createdAt: serverTimestamp(),
          });

          const revId = `rev_${updatedVersion}_${Date.now()}`;
          tx.set(doc(db, 'documents', documentId, 'revisions', revId), {
            id: revId,
            documentId: clampString(documentId, 128),
            version: updatedVersion,
            title: clampString(patch.title, 300),
            contentHtml: clampString(patch.contentHtml, 120000),
            savedByUid: clampString(auditContext.actorId, 128),
            savedByName: clampString(auditContext.actorName, 120),
            summary: clampString(auditContext.comment || `Revision v${updatedVersion}`, 500),
            createdAt: serverTimestamp(),
          });
        }
        return updatedVersion;
      });
      return nextVersion;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  async transitionStatus(
    documentId: string,
    patch: Partial<OfficialDocument> & { status: DocumentStatus },
    audit: Omit<DocumentAuditLog, 'createdAt'>,
    options?: {
      actorRole?: UserRole;
      expectedVersion?: number;
      notification?: Omit<NotificationItem, 'createdAt'>;
    }
  ): Promise<number> {
    const path = `documents/${documentId}`;
    try {
      const nextVersion = await runTransaction(db, async (tx) => {
        const docRef = doc(db, 'documents', documentId);
        const snap = await tx.get(docRef);
        if (!snap.exists()) {
          throw new Error('Document not found.');
        }
        const existing = snap.data() as OfficialDocument;
        const currentVersion = Number(existing.version || 1);
        if (options?.expectedVersion !== undefined && options.expectedVersion !== currentVersion) {
          throw new Error(
            `Version conflict: document changed to v${currentVersion}. Reload before transitioning.`
          );
        }

        if (options?.actorRole) {
          const check = canExecuteTransition({
            from: existing.status,
            to: patch.status,
            actorUid: audit.actorId,
            actorRole: options.actorRole,
            docOwnerId: existing.ownerId,
            assignedReviewerId: existing.reviewerId,
            assignedApproverId: existing.approverId,
          });
          if (!check.allowed) {
            throw new Error(check.reason || 'Transition not permitted.');
          }
        }

        const updatedVersion = currentVersion + 1;
        const updatePayload: Record<string, unknown> = {
          status: patch.status,
          version: updatedVersion,
          updatedAt: serverTimestamp(),
        };
        if (patch.reviewerId !== undefined) updatePayload.reviewerId = clampString(patch.reviewerId, 128);
        if (patch.reviewerName !== undefined) updatePayload.reviewerName = clampString(patch.reviewerName, 120);
        if (patch.approverId !== undefined) updatePayload.approverId = clampString(patch.approverId, 128);
        if (patch.approverName !== undefined) updatePayload.approverName = clampString(patch.approverName, 120);
        if (patch.signatureHash !== undefined) updatePayload.signatureHash = clampString(patch.signatureHash, 256);
        if (patch.signedAt !== undefined) updatePayload.signedAt = clampString(patch.signedAt, 64);
        if (patch.registryCode !== undefined) updatePayload.registryCode = clampString(patch.registryCode, 64);
        if (patch.qrVerifyToken !== undefined) updatePayload.qrVerifyToken = clampString(patch.qrVerifyToken, 128);

        tx.update(docRef, updatePayload);

        tx.set(doc(db, 'documents', documentId, 'auditLogs', audit.id), {
          id: clampString(audit.id, 128),
          documentId: clampString(documentId, 128),
          action: clampString(audit.action, 64),
          actorId: clampString(audit.actorId, 128),
          actorName: clampString(audit.actorName, 120),
          fromStatus: clampString(existing.status, 40),
          toStatus: clampString(patch.status, 40),
          comment: clampString(audit.comment, 1000),
          createdAt: serverTimestamp(),
        });

        if (options?.notification && options.notification.recipientId !== audit.actorId) {
          const notif = options.notification;
          tx.set(doc(db, 'notifications', notif.id), {
            id: clampString(notif.id, 128),
            recipientId: clampString(notif.recipientId, 128),
            documentId: clampString(notif.documentId, 128),
            docTitle: clampString(notif.docTitle, 300),
            type: notif.type,
            dedupeKey: clampString(notif.dedupeKey || `${patch.status}:${documentId}:v${updatedVersion}`, 160),
            messageLo: clampString(notif.messageLo, 500),
            messageEn: clampString(notif.messageEn, 500),
            read: false,
            createdAt: serverTimestamp(),
          });
        }

        return updatedVersion;
      });
      return nextVersion;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  async deleteDraft(documentId: string): Promise<void> {
    const path = `documents/${documentId}`;
    try {
      await deleteDoc(doc(db, 'documents', documentId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  async listAuditLogs(documentId: string): Promise<DocumentAuditLog[]> {
    const path = `documents/${documentId}/auditLogs`;
    try {
      const snap = await getDocs(
        query(collection(db, 'documents', documentId, 'auditLogs'), where('documentId', '==', documentId), limit(60))
      );
      return snap.docs
        .map((d) => d.data() as DocumentAuditLog)
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async listRevisions(documentId: string): Promise<DocumentRevision[]> {
    const path = `documents/${documentId}/revisions`;
    try {
      const snap = await getDocs(
        query(collection(db, 'documents', documentId, 'revisions'), where('documentId', '==', documentId), limit(30))
      );
      return snap.docs
        .map((d) => d.data() as DocumentRevision)
        .sort((a, b) => Number(b.version) - Number(a.version));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async listAttachments(documentId: string): Promise<DocumentAttachment[]> {
    const path = `documents/${documentId}/attachments`;
    try {
      const snap = await getDocs(
        query(collection(db, 'documents', documentId, 'attachments'), where('documentId', '==', documentId), limit(25))
      );
      return snap.docs
        .map((d) => d.data() as DocumentAttachment)
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async addAttachment(attachment: Omit<DocumentAttachment, 'createdAt'>): Promise<void> {
    const path = `documents/${attachment.documentId}/attachments/${attachment.id}`;
    try {
      await setDoc(doc(db, 'documents', attachment.documentId, 'attachments', attachment.id), {
        id: clampString(attachment.id, 128),
        documentId: clampString(attachment.documentId, 128),
        fileName: clampString(attachment.fileName, 255),
        mimeType: clampString(attachment.mimeType, 120),
        fileSize: Math.min(Math.max(0, Number(attachment.fileSize)), 26214400),
        checksum: clampString(attachment.checksum, 128),
        uploadedBy: clampString(attachment.uploadedBy, 128),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export const documentRepo: IDocumentRepository = new FirestoreDocumentRepository();

// Supporting Collection Helpers
export async function listTemplates(): Promise<DocumentTemplate[]> {
  const path = 'templates';
  try {
    const firstBatch = DOCUMENT_TYPE_IDS.slice(0, 11);
    const secondBatch = DOCUMENT_TYPE_IDS.slice(11);
    const [s1, s2] = await Promise.all([
      getDocs(query(collection(db, path), where('docType', 'in', [...firstBatch]), limit(40))),
      getDocs(query(collection(db, path), where('docType', 'in', [...secondBatch]), limit(40))),
    ]);
    const map = new Map<string, DocumentTemplate>();
    s1.docs.forEach((d) => map.set(d.id, d.data() as DocumentTemplate));
    s2.docs.forEach((d) => map.set(d.id, d.data() as DocumentTemplate));
    return Array.from(map.values()).sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTemplate(tpl: Omit<DocumentTemplate, 'createdAt' | 'updatedAt'>): Promise<void> {
  const path = `templates/${tpl.id}`;
  try {
    await setDoc(doc(db, 'templates', tpl.id), {
      id: clampString(tpl.id, 128),
      nameLo: clampString(tpl.nameLo, 200),
      nameEn: clampString(tpl.nameEn, 200),
      docType: tpl.docType,
      department: clampString(tpl.department, 120),
      defaultRecipient: clampString(tpl.defaultRecipient, 250),
      structureHtml: clampString(tpl.structureHtml, 50000),
      descriptionLo: clampString(tpl.descriptionLo, 500),
      descriptionEn: clampString(tpl.descriptionEn, 500),
      placeholders: (tpl.placeholders || []).slice(0, 20),
      requiredFields: (tpl.requiredFields || []).slice(0, 10),
      version: Math.max(1, Number(tpl.version || 1)),
      published: tpl.published ?? true,
      archived: tpl.archived ?? false,
      createdBy: clampString(tpl.createdBy, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTemplate(
  templateId: string,
  patch: Partial<
    Pick<
      DocumentTemplate,
      | 'nameLo'
      | 'nameEn'
      | 'docType'
      | 'department'
      | 'defaultRecipient'
      | 'structureHtml'
      | 'descriptionLo'
      | 'descriptionEn'
      | 'placeholders'
      | 'requiredFields'
      | 'version'
      | 'published'
      | 'archived'
    >
  >
): Promise<void> {
  const path = `templates/${templateId}`;
  try {
    await updateDoc(doc(db, 'templates', templateId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTemplate(templateId: string): Promise<void> {
  const path = `templates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'templates', templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listUserDirectory(): Promise<UserDirectoryEntry[]> {
  const path = 'userDirectory';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('role', 'in', ['staff', 'reviewer', 'executive', 'admin']), limit(100))
    );
    return snap.docs.map((d) => d.data() as UserDirectoryEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createNotification(item: Omit<NotificationItem, 'createdAt'>): Promise<void> {
  const path = `notifications/${item.id}`;
  try {
    await setDoc(doc(db, 'notifications', item.id), {
      id: clampString(item.id, 128),
      recipientId: clampString(item.recipientId, 128),
      documentId: clampString(item.documentId, 128),
      docTitle: clampString(item.docTitle, 300),
      type: item.type,
      dedupeKey: clampString(item.dedupeKey || `${item.type}:${item.documentId}:${Date.now()}`, 160),
      messageLo: clampString(item.messageLo, 500),
      messageEn: clampString(item.messageEn, 500),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function mapStatusToNotificationType(status: DocumentStatus): NotificationEventType {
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

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(notifications: NotificationItem[]): Promise<void> {
  const unread = notifications.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.slice(0, 50).forEach((item) => {
      batch.update(doc(db, 'notifications', item.id), { read: true });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function getOrgSettings(): Promise<OrgSettings | null> {
  const path = 'orgSettings/default';
  try {
    const snap = await getDoc(doc(db, 'orgSettings', 'default'));
    return snap.exists() ? (snap.data() as OrgSettings) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveOrgSettings(settings: Omit<OrgSettings, 'updatedAt'>): Promise<void> {
  const path = `orgSettings/${settings.id}`;
  try {
    await setDoc(doc(db, 'orgSettings', settings.id), {
      ...settings,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserRoleAdmin(uid: string, role: UserProfile['role'], active = true): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), { role, active, updatedAt: serverTimestamp() });
    batch.update(doc(db, 'userDirectory', uid), { role, active, updatedAt: serverTimestamp() });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function listDepartments(): Promise<DepartmentRecord[]> {
  const path = 'departments';
  try {
    const snap = await getDocs(query(collection(db, path), where('active', 'in', [true, false]), limit(50)));
    return snap.docs.map((d) => d.data() as DepartmentRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveDepartment(dept: Omit<DepartmentRecord, 'updatedAt'>): Promise<void> {
  const path = `departments/${dept.id}`;
  try {
    await setDoc(doc(db, 'departments', dept.id), {
      ...dept,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDepartment(deptId: string): Promise<void> {
  const path = `departments/${deptId}`;
  try {
    await deleteDoc(doc(db, 'departments', deptId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listStamps(): Promise<DigitalStampRecord[]> {
  const path = 'stamps';
  try {
    const snap = await getDocs(query(collection(db, path), where('active', 'in', [true, false]), limit(50)));
    return snap.docs.map((d) => d.data() as DigitalStampRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStamp(stamp: Omit<DigitalStampRecord, 'updatedAt'>): Promise<void> {
  const path = `stamps/${stamp.id}`;
  try {
    await setDoc(doc(db, 'stamps', stamp.id), {
      ...stamp,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStamp(stampId: string): Promise<void> {
  const path = `stamps/${stampId}`;
  try {
    await deleteDoc(doc(db, 'stamps', stampId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getWorkflowConfig(): Promise<WorkflowConfigRecord | null> {
  const path = 'workflowConfigs/default';
  try {
    const snap = await getDoc(doc(db, 'workflowConfigs', 'default'));
    return snap.exists() ? (snap.data() as WorkflowConfigRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveWorkflowConfig(cfg: Omit<WorkflowConfigRecord, 'updatedAt'>): Promise<void> {
  const path = `workflowConfigs/${cfg.id}`;
  try {
    await setDoc(doc(db, 'workflowConfigs', cfg.id), {
      ...cfg,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
