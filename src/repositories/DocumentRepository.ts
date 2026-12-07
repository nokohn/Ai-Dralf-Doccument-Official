import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  DocumentAttachment,
  DocumentAuditLog,
  DocumentStatus,
  DocumentTemplate,
  NotificationItem,
  OfficialDocument,
  OrgSettings,
  UserDirectoryEntry,
  UserProfile,
} from '../types/document';

/**
 * Enterprise Repository Abstraction:
 * Supports Firebase Firestore for active prototype persistence and
 * defines a clean adapter contract for PostgreSQL / Cloud SQL deployment.
 */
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
      | 'recipient'
      | 'contentHtml'
      | 'summary'
      | 'priority'
      | 'tags'
      | 'aiAssisted'
    >,
    auditContext?: {
      actorId: string;
      actorName: string;
      currentStatus: string;
      action?: string;
      comment?: string;
    }
  ): Promise<void>;
  transitionStatus(
    documentId: string,
    patch: Partial<OfficialDocument> & { status: DocumentStatus },
    audit: Omit<DocumentAuditLog, 'createdAt'>
  ): Promise<void>;
  deleteDraft(documentId: string): Promise<void>;
  listAuditLogs(documentId: string): Promise<DocumentAuditLog[]>;
  listAttachments(documentId: string): Promise<DocumentAttachment[]>;
  addAttachment(attachment: Omit<DocumentAttachment, 'createdAt'>): Promise<void>;
}

function clampString(value: string | undefined | null, maxLen: number): string {
  return (value ?? '').slice(0, maxLen);
}

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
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
      const isPrivileged = role === 'reviewer' || role === 'executive' || role === 'admin';
      const docsRef = collection(db, path);

      if (isPrivileged) {
        const snap = await getDocs(query(docsRef, orderBy('updatedAt', 'desc'), limit(60)));
        return snap.docs.map((d) => d.data() as OfficialDocument);
      }

      // Query user's own documents and published/registered documents in bounded queries without composite index requirement
      const [ownSnap, registeredSnap] = await Promise.all([
        getDocs(query(docsRef, where('ownerId', '==', uid), limit(40))),
        getDocs(query(docsRef, where('status', '==', 'registered'), limit(20))),
      ]);

      const merged = new Map<string, OfficialDocument>();
      ownSnap.docs.forEach((d) => merged.set(d.id, d.data() as OfficialDocument));
      registeredSnap.docs.forEach((d) => merged.set(d.id, d.data() as OfficialDocument));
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
      const sanitized: Record<string, unknown> = {
        id: clampString(docData.id, 128),
        docNumber: clampString(docData.docNumber, 64),
        title: clampString(docData.title, 300),
        titleEn: clampString(docData.titleEn, 300),
        docType: docData.docType,
        language: docData.language,
        department: clampString(docData.department, 120),
        recipient: clampString(docData.recipient, 250),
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
        signedAt: '',
        registryCode: '',
        qrVerifyToken: '',
        tags: (docData.tags || []).slice(0, 10).map((t) => clampString(t, 40)),
        aiAssisted: Boolean(docData.aiAssisted),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'documents', docData.id), sanitized);

      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'documents', docData.id, 'auditLogs', logId), {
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
      | 'recipient'
      | 'contentHtml'
      | 'summary'
      | 'priority'
      | 'tags'
      | 'aiAssisted'
    >,
    auditContext?: {
      actorId: string;
      actorName: string;
      currentStatus: string;
      action?: string;
      comment?: string;
    }
  ): Promise<void> {
    const path = `documents/${documentId}`;
    try {
      await updateDoc(doc(db, 'documents', documentId), {
        title: clampString(patch.title, 300),
        titleEn: clampString(patch.titleEn, 300),
        docType: patch.docType,
        language: patch.language,
        department: clampString(patch.department, 120),
        recipient: clampString(patch.recipient, 250),
        contentHtml: clampString(patch.contentHtml, 120000),
        summary: clampString(patch.summary, 2000),
        priority: patch.priority,
        tags: (patch.tags || []).slice(0, 10).map((t) => clampString(t, 40)),
        aiAssisted: Boolean(patch.aiAssisted),
        updatedAt: serverTimestamp(),
      });

      if (auditContext) {
        const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await setDoc(doc(db, 'documents', documentId, 'auditLogs', logId), {
          id: logId,
          documentId: clampString(documentId, 128),
          action: clampString(auditContext.action || 'EDIT_CONTENT', 64),
          actorId: clampString(auditContext.actorId, 128),
          actorName: clampString(auditContext.actorName, 120),
          fromStatus: clampString(auditContext.currentStatus, 40),
          toStatus: clampString(auditContext.currentStatus, 40),
          comment: clampString(auditContext.comment || 'Updated document content and metadata', 1000),
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  async transitionStatus(
    documentId: string,
    patch: Partial<OfficialDocument> & { status: DocumentStatus },
    audit: Omit<DocumentAuditLog, 'createdAt'>
  ): Promise<void> {
    const path = `documents/${documentId}`;
    try {
      const updatePayload: Record<string, unknown> = {
        status: patch.status,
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

      await updateDoc(doc(db, 'documents', documentId), updatePayload);

      await setDoc(doc(db, 'documents', documentId, 'auditLogs', audit.id), {
        id: clampString(audit.id, 128),
        documentId: clampString(documentId, 128),
        action: clampString(audit.action, 64),
        actorId: clampString(audit.actorId, 128),
        actorName: clampString(audit.actorName, 120),
        fromStatus: clampString(audit.fromStatus, 40),
        toStatus: clampString(audit.toStatus, 40),
        comment: clampString(audit.comment, 1000),
        createdAt: serverTimestamp(),
      });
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
        query(collection(db, 'documents', documentId, 'auditLogs'), where('documentId', '==', documentId), limit(50))
      );
      return snap.docs
        .map((d) => d.data() as DocumentAuditLog)
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async listAttachments(documentId: string): Promise<DocumentAttachment[]> {
    const path = `documents/${documentId}/attachments`;
    try {
      const snap = await getDocs(
        query(collection(db, 'documents', documentId, 'attachments'), where('documentId', '==', documentId), limit(20))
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

/**
 * Enterprise Cloud SQL / PostgreSQL Repository Adapter (for production migration via REST/SQL backend)
 */
export class PostgresDocumentRepository implements IDocumentRepository {
  private readonly baseUrl: string;

  constructor(baseUrl = '/api/v1/enterprise') {
    this.baseUrl = baseUrl;
  }

  private async request<T>(endpoint: string, options?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${endpoint}`, options);
    if (!res.ok) throw new Error(`Enterprise SQL API error: ${res.status}`);
    return (await res.json()) as T;
  }

  listDocuments() {
    return this.request<OfficialDocument[]>('/documents');
  }
  getDocument(id: string) {
    return this.request<OfficialDocument | null>(`/documents/${encodeURIComponent(id)}`);
  }
  createDocument(docData: Omit<OfficialDocument, 'createdAt' | 'updatedAt'>) {
    return this.request<void>('/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(docData),
    });
  }
  updateDraftContent(id: string, patch: Partial<OfficialDocument>) {
    return this.request<void>(`/documents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  }
  transitionStatus(id: string, patch: Partial<OfficialDocument> & { status: DocumentStatus }, audit: Omit<DocumentAuditLog, 'createdAt'>) {
    return this.request<void>(`/documents/${encodeURIComponent(id)}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patch, audit }),
    });
  }
  deleteDraft(id: string) {
    return this.request<void>(`/documents/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }
  listAuditLogs(id: string) {
    return this.request<DocumentAuditLog[]>(`/documents/${encodeURIComponent(id)}/audit-logs`);
  }
  listAttachments(id: string) {
    return this.request<DocumentAttachment[]>(`/documents/${encodeURIComponent(id)}/attachments`);
  }
  addAttachment(attachment: Omit<DocumentAttachment, 'createdAt'>) {
    return this.request<void>(`/documents/${encodeURIComponent(attachment.documentId)}/attachments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(attachment),
    });
  }
}

export const documentRepo: IDocumentRepository = new FirestoreDocumentRepository();

// Supporting Collection Helpers
export async function listTemplates(): Promise<DocumentTemplate[]> {
  const path = 'templates';
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('docType', 'in', ['official_letter', 'proposal', 'memo', 'decision', 'report', 'contract']),
        limit(30)
      )
    );
    return snap.docs
      .map((d) => d.data() as DocumentTemplate)
      .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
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
      createdBy: clampString(tpl.createdBy, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserDirectory(): Promise<UserDirectoryEntry[]> {
  const path = 'userDirectory';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('role', 'in', ['staff', 'reviewer', 'executive', 'admin']), limit(50))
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
      messageLo: clampString(item.messageLo, 500),
      messageEn: clampString(item.messageEn, 500),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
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

export async function updateUserRoleAdmin(uid: string, role: UserProfile['role']): Promise<void> {
  try {
    await Promise.all([
      updateDoc(doc(db, 'users', uid), { role, updatedAt: serverTimestamp() }),
      updateDoc(doc(db, 'userDirectory', uid), { role, updatedAt: serverTimestamp() }),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}
