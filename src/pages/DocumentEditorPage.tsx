import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import DOMPurify from 'dompurify';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FilePenLine,
  History,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Printer,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { A4DocumentPreview } from '../components/A4DocumentPreview';
import { DocumentHistory } from '../components/DocumentHistory';
import { RichTextEditor } from '../components/RichTextEditor';
import { DOCUMENT_TYPES, validateDocumentRequiredFields } from '../config/documentTypes';
import {
  getAvailableTransitions,
  isEditableStatus,
  isImmutableStatus,
  type DocumentStatus,
} from '../config/workflowMatrix';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  documentRepo,
  listUserDirectory,
  mapStatusToNotificationType,
} from '../repositories/DocumentRepository';
import {
  requestAiRefine,
  requestDocumentSnapshot,
  requestRegisterDocument,
  requestRevokeDocument,
  requestSignHash,
  type RefineAction,
} from '../services/aiClient';
import {
  DEFAULT_A4_MARGINS,
  LHSE_DEPARTMENTS,
  type DocumentAttachment,
  type DocumentLanguage,
  type DocumentPriority,
  type DocumentRevision,
  type DocumentType,
  type ImmutableDocumentSnapshot,
  type OfficialDocument,
  type UserDirectoryEntry,
} from '../types/document';
import { exportDocumentToDocx } from '../utils/exportDocx';
import { showCommentPrompt, showConfirmDialog, showErrorAlert, showSuccessToast } from '../utils/swal';

interface DocumentEditorPageProps {
  onRefresh: () => Promise<void>;
}

export function DocumentEditorPage({ onRefresh }: DocumentEditorPageProps) {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile, authReady } = useAuth();
  const { language, t } = useTheme();

  const isNew = !id || id === 'new';
  const navState = location.state as {
    template?: {
      id?: string;
      version?: number;
      docType: DocumentType;
      department: string;
      defaultRecipient: string;
      structureHtml: string;
      nameLo: string;
      nameEn: string;
    };
    missingFieldsWarnings?: string[];
  } | null;

  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [sidePanelOpen, setSidePanelOpen] = useState(true);
  const [sidePanelTab, setSidePanelTab] = useState<'workflow' | 'history'>('workflow');
  const [complianceNotes, setComplianceNotes] = useState<string[]>([]);
  const [aiWarnings, setAiWarnings] = useState<string[]>(navState?.missingFieldsWarnings || []);
  const [autosaveStatus, setAutosaveStatus] = useState('');
  const [immutableSnapshot, setImmutableSnapshot] = useState<ImmutableDocumentSnapshot | null>(null);
  const [snapshotProofVerified, setSnapshotProofVerified] = useState<boolean | undefined>(undefined);
  const dirtyRef = useRef(false);
  const sidePanelRef = useRef<HTMLDivElement>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  // Pending AI Suggestion Diff State (never silently overwrite)
  const [pendingAiSuggestion, setPendingAiSuggestion] = useState<{
    action: RefineAction;
    originalHtml: string;
    suggestedHtml: string;
    summary?: string;
    complianceNotes?: string[];
    targetSelection?: string;
  } | null>(null);

  const [docData, setDocData] = useState<OfficialDocument>(() => {
    const year = new Date().getFullYear();
    const deptCode =
      LHSE_DEPARTMENTS.find(
        (d) => d.lo === (navState?.template?.department || profile?.department)
      )?.id || 'GEN';
    return {
      id: isNew ? `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}` : id || '',
      docNumber: `DRAFT-${deptCode}-${year}-${String(Math.floor(1000 + Math.random() * 8999))}`,
      title: navState?.template?.nameLo || '',
      titleEn: navState?.template?.nameEn || '',
      docType: navState?.template?.docType || 'official_letter',
      language: 'lo',
      department: navState?.template?.department || profile?.department || LHSE_DEPARTMENTS[0].lo,
      departmentId: deptCode,
      recipient: navState?.template?.defaultRecipient || '',
      references: '',
      contentHtml: navState?.template?.structureHtml || '<p></p>',
      summary: '',
      status: 'draft',
      priority: 'normal',
      confidentialAiApproved: false,
      marginConfig: DEFAULT_A4_MARGINS,
      templateId: navState?.template?.id,
      templateVersion: navState?.template?.version || 1,
      version: 1,
      ownerId: profile?.uid || '',
      ownerName: profile?.displayName || '',
      reviewerId: '',
      reviewerName: '',
      approverId: '',
      approverName: '',
      signatureHash: '',
      integrityProofType: '',
      signedAt: '',
      registryCode: '',
      qrVerifyToken: '',
      tags: [],
      aiAssisted: false,
    };
  });

  const [attachments, setAttachments] = useState<DocumentAttachment[]>([]);
  const [revisions, setRevisions] = useState<DocumentRevision[]>([]);
  const [directory, setDirectory] = useState<UserDirectoryEntry[]>([]);
  const [selectedReviewerId, setSelectedReviewerId] = useState('');
  const [selectedApproverId, setSelectedApproverId] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        try {
          const dirList = await listUserDirectory();
          if (active) setDirectory(dirList);
        } catch (dirErr) {
          console.warn('Directory lookup fallback:', dirErr);
        }

        if (!isNew && id) {
          setLoading(true);
          const loaded = await documentRepo.getDocument(id);
          if (!loaded) {
            if (active) navigate('/documents');
            return;
          }
          const [files, revs] = await Promise.all([
            documentRepo.listAttachments(id),
            documentRepo.listRevisions(id).catch(() => []),
          ]);
          if (active) {
            dirtyRef.current = false;
            setDocData({
              ...loaded,
              marginConfig: loaded.marginConfig || DEFAULT_A4_MARGINS,
              version: loaded.version || 1,
            });
            setSelectedReviewerId(loaded.reviewerId || '');
            setSelectedApproverId(loaded.approverId || '');
            setAttachments(files);
            setRevisions(revs);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [id, isNew, navigate]);

  // Real-time Firestore listener so edits, approvals, and status changes stay live alongside DocumentHistory
  useEffect(() => {
    if (!authReady || !user || isNew || !id) return;
    const docPath = `documents/${id}`;
    const unsubscribe = onSnapshot(
      doc(db, 'documents', id),
      (snap) => {
        if (!snap.exists()) return;
        const remote = snap.data() as OfficialDocument;
        setDocData((prev) => {
          const base = {
            ...prev,
            status: remote.status,
            version: remote.version || 1,
            docNumber: remote.docNumber || prev.docNumber,
            registryCode: remote.registryCode ?? prev.registryCode,
            qrVerifyToken: remote.qrVerifyToken ?? prev.qrVerifyToken,
            reviewerId: remote.reviewerId ?? prev.reviewerId,
            reviewerName: remote.reviewerName ?? prev.reviewerName,
            approverId: remote.approverId ?? prev.approverId,
            approverName: remote.approverName ?? prev.approverName,
            signatureHash: remote.signatureHash ?? prev.signatureHash,
            integrityProofType: remote.integrityProofType ?? prev.integrityProofType,
            signedAt: remote.signedAt ?? prev.signedAt,
            signedByUid: remote.signedByUid ?? prev.signedByUid,
            signedByName: remote.signedByName ?? prev.signedByName,
            signingConsentAt: remote.signingConsentAt ?? prev.signingConsentAt,
            issuedAt: remote.issuedAt ?? prev.issuedAt,
            revokedAt: remote.revokedAt ?? prev.revokedAt,
            revocationReason: remote.revocationReason ?? prev.revocationReason,
            signingKeyId: remote.signingKeyId ?? prev.signingKeyId,
            latestSignedSnapshotId: remote.latestSignedSnapshotId ?? prev.latestSignedSnapshotId,
            latestIssuedSnapshotId: remote.latestIssuedSnapshotId ?? prev.latestIssuedSnapshotId,
            updatedAt: remote.updatedAt,
          };
          if (dirtyRef.current) {
            return base;
          }
          return {
            ...base,
            title: remote.title,
            titleEn: remote.titleEn,
            docType: remote.docType,
            language: remote.language,
            department: remote.department,
            departmentId: remote.departmentId,
            recipient: remote.recipient,
            references: remote.references,
            contentHtml: remote.contentHtml,
            summary: remote.summary,
            priority: remote.priority,
            confidentialAiApproved: remote.confidentialAiApproved,
            dueDate: remote.dueDate,
            retentionYears: remote.retentionYears,
            relatedDocumentIds: remote.relatedDocumentIds,
            marginConfig: remote.marginConfig || DEFAULT_A4_MARGINS,
            tags: remote.tags,
            aiAssisted: remote.aiAssisted,
          };
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, docPath);
      }
    );
    return unsubscribe;
  }, [authReady, user, isNew, id]);

  // Load & cryptographically verify immutable snapshot for locked/signed/issued documents
  useEffect(() => {
    let active = true;
    if (!authReady || !user || isNew || !id || !isImmutableStatus(docData.status)) {
      setImmutableSnapshot(null);
      setSnapshotProofVerified(undefined);
      return;
    }
    requestDocumentSnapshot(id)
      .then((res) => {
        if (!active) return;
        setImmutableSnapshot(res.snapshot);
        setSnapshotProofVerified(res.proofVerified);
      })
      .catch(() => {
        if (!active) return;
        setImmutableSnapshot(null);
        setSnapshotProofVerified(undefined);
      });
    return () => {
      active = false;
    };
  }, [authReady, user, isNew, id, docData.status, docData.latestSignedSnapshotId, docData.latestIssuedSnapshotId]);

  const isLocked = !isNew && isImmutableStatus(docData.status);
  const canEditContent =
    !isLocked &&
    (isNew || isEditableStatus(docData.status)) &&
    (!profile || docData.ownerId === profile.uid || profile.role === 'admin' || isNew);

  // Local draft autosave recovery buffer
  useEffect(() => {
    if (!canEditContent || !docData.id) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          `lhse_autosave_${docData.id}`,
          JSON.stringify({
            title: docData.title,
            contentHtml: docData.contentHtml,
            savedAt: new Date().toISOString(),
          })
        );
        setAutosaveStatus(
          language === 'lo' ? 'ບັນທຶກສຳຮອງອັດຕະໂນມັດແລ້ວ' : 'Local backup synced'
        );
      } catch {
        // ignore storage quota
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [docData.id, docData.title, docData.contentHtml, canEditContent, language]);

  const missingFields = useMemo(
    () =>
      validateDocumentRequiredFields({
        docType: docData.docType,
        title: docData.title,
        department: docData.department,
        recipient: docData.recipient,
        contentHtml: docData.contentHtml,
        references: docData.references,
      }),
    [docData]
  );

  const availableTransitions = useMemo(() => {
    if (!profile || isNew) return [];
    return getAvailableTransitions({
      status: docData.status,
      actorUid: profile.uid,
      actorRole: profile.role,
      docOwnerId: docData.ownerId,
      assignedReviewerId: docData.reviewerId,
      assignedApproverId: docData.approverId,
    });
  }, [profile, isNew, docData]);

  const handleSave = async () => {
    if (!profile || isLocked) return;
    if (!docData.title.trim()) {
      await showErrorAlert(
        language === 'lo' ? 'ກະລຸນາປ້ອນຫົວຂໍ້' : 'Title Required',
        language === 'lo'
          ? 'ກະລຸນາປ້ອນເລື່ອງເອກະສານກ່ອນບັນທຶກ'
          : 'Please enter a document subject before saving.'
      );
      return;
    }

    setSaving(true);
    try {
      if (isNew) {
        await documentRepo.createDocument({
          ...docData,
          ownerId: profile.uid,
          ownerName: profile.displayName,
        });
        dirtyRef.current = false;
        await onRefresh();
        await showSuccessToast(language === 'lo' ? 'ບັນທຶກສຳເລັດ' : 'Draft saved');
        navigate(`/documents/${docData.id}`, { replace: true });
      } else {
        const nextVersion = await documentRepo.updateDraftContent(
          docData.id,
          {
            title: docData.title,
            titleEn: docData.titleEn,
            docType: docData.docType,
            language: docData.language,
            department: docData.department,
            departmentId: docData.departmentId,
            recipient: docData.recipient,
            references: docData.references,
            contentHtml: docData.contentHtml,
            summary: docData.summary,
            priority: docData.priority,
            confidentialAiApproved: docData.confidentialAiApproved,
            marginConfig: docData.marginConfig,
            dueDate: docData.dueDate,
            retentionYears: docData.retentionYears,
            relatedDocumentIds: docData.relatedDocumentIds,
            tags: docData.tags,
            aiAssisted: docData.aiAssisted,
          },
          {
            actorId: profile.uid,
            actorName: profile.displayName,
            currentStatus: docData.status,
            expectedVersion: docData.version || 1,
            action: docData.aiAssisted ? 'AI_REFINE' : 'EDIT_CONTENT',
            comment: `${docData.title}`,
          }
        );
        const revs = await documentRepo.listRevisions(docData.id).catch(() => []);
        dirtyRef.current = false;
        setRevisions(revs);
        setDocData((prev) => ({ ...prev, version: nextVersion }));
        await onRefresh();
        await showSuccessToast(language === 'lo' ? 'ອັບເດດສະບັບຮ່າງແລ້ວ' : `Saved v${nextVersion}`);
      }
    } catch (error) {
      await showErrorAlert('Save Failed', error instanceof Error ? error.message : 'Unable to save document.');
    } finally {
      setSaving(false);
    }
  };

  const handleAiRefine = async (
    action: RefineAction,
    selectedText?: string,
    customInstruction?: string
  ) => {
    const sourceContent =
      action === 'rewrite_selection' && selectedText ? selectedText : docData.contentHtml;
    if (!sourceContent.trim() || sourceContent === '<p></p>') {
      await showErrorAlert(
        language === 'lo' ? 'ບໍ່ມີເນື້ອໃນ' : 'Empty Document',
        language === 'lo' ? 'ກະລຸນາພິມເນື້ອໃນກ່ອນໃຊ້ AI' : 'Please write some text before running AI refinement.'
      );
      return;
    }
    if (docData.priority === 'confidential' && !docData.confidentialAiApproved) {
      await showErrorAlert(
        language === 'lo' ? 'ຕ້ອງຢືນຢັນສິດເອກະສານລັບ' : 'Confidential Authorization Required',
        language === 'lo'
          ? 'ກະລຸນາເປີດໃຊ້ການຢືນຢັນສິດ AI ສຳລັບເອກະສານລັບຢູ່ດ້ານເທິງກ່ອນ.'
          : 'Enable organizational confidential AI authorization in metadata before invoking Gemini.'
      );
      return;
    }

    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    setAiLoading(true);
    try {
      const result = await requestAiRefine(
        {
          action,
          contentHtml: sourceContent,
          language: docData.language,
          docType: docData.docType,
          documentId: isNew ? undefined : docData.id,
          customInstruction,
          confidentialAiApproved: docData.confidentialAiApproved,
        },
        { signal: controller.signal }
      );

      if (result.missingFieldsWarnings && result.missingFieldsWarnings.length > 0) {
        setAiWarnings(result.missingFieldsWarnings);
      }

      if (action === 'summarize' || action === 'compliance_check') {
        setDocData((prev) => ({ ...prev, summary: result.summary || prev.summary }));
        if (result.complianceNotes && result.complianceNotes.length > 0) {
          setComplianceNotes(result.complianceNotes);
        }
        await showSuccessToast(language === 'lo' ? 'ກວດສອບສຳເລັດ' : 'Analysis complete');
      } else {
        setPendingAiSuggestion({
          action,
          originalHtml:
            action === 'rewrite_selection' && selectedText ? `<p>${selectedText}</p>` : docData.contentHtml,
          suggestedHtml: result.contentHtml,
          summary: result.summary,
          complianceNotes: result.complianceNotes,
          targetSelection: action === 'rewrite_selection' ? selectedText : undefined,
        });
      }
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') {
        await showSuccessToast(language === 'lo' ? 'ຍົກເລີກຄຳຂໍ AI ແລ້ວ' : 'AI request cancelled');
      } else {
        await showErrorAlert('AI Error', error instanceof Error ? error.message : 'AI refinement failed');
      }
    } finally {
      aiAbortRef.current = null;
      setAiLoading(false);
    }
  };

  const acceptAiSuggestion = () => {
    if (!pendingAiSuggestion) return;
    dirtyRef.current = true;
    setDocData((prev) => {
      let nextHtml = pendingAiSuggestion.suggestedHtml;
      if (pendingAiSuggestion.targetSelection) {
        const cleanReplacement = pendingAiSuggestion.suggestedHtml
          .replace(/^<p>/i, '')
          .replace(/<\/p>$/i, '')
          .trim();
        nextHtml = prev.contentHtml.includes(pendingAiSuggestion.targetSelection)
          ? prev.contentHtml.replace(pendingAiSuggestion.targetSelection, cleanReplacement)
          : `${prev.contentHtml}\n${pendingAiSuggestion.suggestedHtml}`;
      }
      return {
        ...prev,
        contentHtml: nextHtml,
        summary: pendingAiSuggestion.summary || prev.summary,
        aiAssisted: true,
      };
    });
    if (pendingAiSuggestion.complianceNotes?.length) {
      setComplianceNotes(pendingAiSuggestion.complianceNotes);
    }
    setPendingAiSuggestion(null);
    void showSuccessToast(language === 'lo' ? 'ນຳໃຊ້ຄຳແນະນຳ AI ແລ້ວ' : 'AI suggestion applied');
  };

  const handleTransition = async (rule: (typeof availableTransitions)[number]) => {
    if (!profile || isNew) return;
    const nextStatus = rule.to;

    let comment = '';
    if (rule.requiresComment) {
      const input = await showCommentPrompt({
        title: language === 'lo' ? rule.labelLo : rule.labelEn,
        inputLabel: language === 'lo' ? 'ລະບຸເຫດຜົນ / ໝາຍເຫດ' : 'Reason / Comment',
        placeholder: language === 'lo' ? 'ປ້ອນລາຍລະອຽດ...' : 'Enter required details...',
        confirmText: language === 'lo' ? 'ຢືນຢັນ' : 'Confirm',
        cancelText: t.actions.cancel,
        required: true,
      });
      if (input === null) return;
      comment = input;
    } else if (nextStatus === 'signed') {
      const confirmed = await showConfirmDialog({
        title: language === 'lo' ? 'ຢືນຢັນການລົງລາຍເຊັນ HMAC' : 'Confirm HMAC Integrity Proof Signing',
        text:
          language === 'lo'
            ? 'ທ່ານຍິນຍອມຢັ້ງຢືນເນື້ອໃນສະບັບນີ້ດ້ວຍ HMAC-SHA256 Integrity Proof (ໝາຍເຫດ: ນີ້ແມ່ນລະຫັດຢັ້ງຢືນຄວາມຖືກຕ້ອງພາຍໃນ, ບໍ່ແມ່ນໃບຢັ້ງຢືນ PKI ທາງກົດໝາຍ). ຫຼັງລົງນາມແລ້ວເນື້ອໃນຈະຖືກລັອກ.'
            : 'By confirming, you consent to sign an HMAC-SHA256 Integrity Proof over the stored document version (not a qualified PKI legal certificate). Content becomes locked once signed.',
        confirmText: language === 'lo' ? 'ຍິນຍອມ & ລົງນາມ' : 'I Consent & Sign Proof',
        cancelText: t.actions.cancel,
      });
      if (!confirmed) return;
    } else {
      const confirmed = await showConfirmDialog({
        title: language === 'lo' ? rule.labelLo : rule.labelEn,
        text: docData.title,
        confirmText: language === 'lo' ? 'ຢືນຢັນ' : 'Confirm',
        cancelText: t.actions.cancel,
      });
      if (!confirmed) return;
    }

    setSaving(true);
    const idempotencyKey = `${docData.id}_${nextStatus}_v${docData.version || 1}`;
    try {
      if (nextStatus === 'signed') {
        await requestSignHash({
          documentId: docData.id,
          consentConfirmed: true,
          expectedVersion: docData.version || 1,
          idempotencyKey,
        });
      } else if (nextStatus === 'registered' || nextStatus === 'issued') {
        await requestRegisterDocument({
          documentId: docData.id,
          issueImmediately: nextStatus === 'issued',
          expectedVersion: docData.version || 1,
          idempotencyKey,
        });
      } else if (nextStatus === 'revoked') {
        await requestRevokeDocument({
          documentId: docData.id,
          reason: comment,
          expectedVersion: docData.version || 1,
        });
      } else {
        const reviewerEntry = directory.find((u) => u.uid === selectedReviewerId);
        const approverEntry = directory.find((u) => u.uid === selectedApproverId);
        const patch: Partial<OfficialDocument> & { status: DocumentStatus } = {
          status: nextStatus,
        };

        if (nextStatus === 'pending_review' || nextStatus === 'submitted') {
          patch.reviewerId = reviewerEntry?.uid || docData.reviewerId || profile.uid;
          patch.reviewerName = reviewerEntry?.displayName || docData.reviewerName || profile.displayName;
          patch.approverId = approverEntry?.uid || docData.approverId || '';
          patch.approverName = approverEntry?.displayName || docData.approverName || '';
        } else if (nextStatus === 'pending_approval') {
          patch.reviewerId = docData.reviewerId || profile.uid;
          patch.reviewerName = docData.reviewerName || profile.displayName;
          patch.approverId = approverEntry?.uid || docData.approverId || profile.uid;
          patch.approverName = approverEntry?.displayName || docData.approverName || profile.displayName;
        } else if (nextStatus === 'approved' || nextStatus === 'pending_signature') {
          patch.approverId = approverEntry?.uid || profile.uid;
          patch.approverName = approverEntry?.displayName || profile.displayName;
        }

        const targetRecipient =
          nextStatus === 'pending_review'
            ? patch.reviewerId
            : nextStatus === 'pending_approval' || nextStatus === 'pending_signature'
            ? patch.approverId
            : docData.ownerId;

        const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await documentRepo.transitionStatus(
          docData.id,
          patch,
          {
            id: logId,
            documentId: docData.id,
            action: rule.action,
            actorId: profile.uid,
            actorName: profile.displayName,
            fromStatus: docData.status,
            toStatus: nextStatus,
            comment: comment || `${rule.labelEn}`,
          },
          {
            actorRole: profile.role,
            expectedVersion: docData.version || 1,
            notification:
              targetRecipient && targetRecipient !== profile.uid
                ? {
                    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    recipientId: targetRecipient,
                    documentId: docData.id,
                    docTitle: docData.title,
                    type: mapStatusToNotificationType(nextStatus),
                    messageLo: `ເອກະສານ "${docData.title}" ປ່ຽນສະຖານະເປັນ ${t.statuses[nextStatus]}`,
                    messageEn: `Document "${docData.title}" moved to ${t.statuses[nextStatus]}`,
                    read: false,
                  }
                : undefined,
          }
        );
      }

      const updatedDoc = await documentRepo.getDocument(docData.id);
      if (updatedDoc) setDocData(updatedDoc);
      await onRefresh();
      await showSuccessToast(t.statuses[nextStatus]);
    } catch (error) {
      await showErrorAlert('Workflow Error', error instanceof Error ? error.message : 'Unable to update status.');
    } finally {
      setSaving(false);
    }
  };

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile || isNew) return;
    try {
      const buffer = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      const checksum = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      const attId = `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await documentRepo.addAttachment({
        id: attId,
        documentId: docData.id,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        checksum,
        uploadedBy: profile.uid,
      });

      const list = await documentRepo.listAttachments(docData.id);
      setAttachments(list);
      await showSuccessToast(language === 'lo' ? 'ແນບຂໍ້ມູນເອກະສານແລ້ວ' : 'Attachment checksum recorded');
    } catch (error) {
      await showErrorAlert('Attachment Error', error instanceof Error ? error.message : 'Failed to record attachment.');
    }
  };

  const handleDelete = async () => {
    if (isNew) return;
    const confirmed = await showConfirmDialog({
      title: t.actions.deleteDraft,
      text: docData.title,
      confirmText: t.actions.deleteDraft,
      cancelText: t.actions.cancel,
      icon: 'warning',
    });
    if (!confirmed) return;

    await documentRepo.deleteDraft(docData.id);
    await onRefresh();
    await showSuccessToast(language === 'lo' ? 'ລຶບສະບັບຮ່າງແລ້ວ' : 'Draft deleted');
    navigate('/documents');
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-16 rounded-2xl bg-white dark:bg-[#1F2937] animate-pulse" />
        <div className="h-96 rounded-2xl bg-white dark:bg-[#1F2937] animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Action Toolbar */}
      <div className="no-print bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/documents')}
            className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
              <span className="font-tabular font-semibold">{docData.registryCode || docData.docNumber}</span>
              <span>·</span>
              <span className="font-semibold text-[var(--accent-primary)] dark:text-emerald-400">
                {t.statuses[docData.status]}
              </span>
              <span>·</span>
              <span className="font-tabular">v{docData.version || 1}</span>
              {isLocked && (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                  <Lock className="w-3 h-3" />
                  {language === 'lo' ? 'ລັອກແລ້ວ' : 'Locked'}
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white truncate">
              {docData.title || t.actions.newDoc}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'edit' ? 'preview' : 'edit')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            {viewMode === 'edit' ? <Eye className="w-3.5 h-3.5" /> : <FilePenLine className="w-3.5 h-3.5" />}
            <span>{viewMode === 'edit' ? t.actions.previewA4 : t.actions.editMode}</span>
          </button>

          <button
            type="button"
            onClick={() => exportDocumentToDocx(docData, docData.marginConfig, immutableSnapshot)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.actions.exportDocx}</span>
          </button>

          <button
            type="button"
            title={
              language === 'lo'
                ? 'ເປີດໜ້າຕ່າງພິມຂອງ Browser ເພື່ອບັນທຶກເປັນ PDF ມາດຕະຖານ A4'
                : 'Opens browser Print dialog to Save as PDF (A4 layout)'
            }
            onClick={() => {
              setViewMode('preview');
              setTimeout(() => window.print(), 180);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t.actions.printPdf}</span>
          </button>

          {aiLoading && (
            <button
              type="button"
              onClick={() => aiAbortRef.current?.abort()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-red-50 text-red-700 border border-red-200"
            >
              <X className="w-3.5 h-3.5" />
              <span>{language === 'lo' ? 'ຢຸດ AI' : 'Cancel AI'}</span>
            </button>
          )}

          {!isNew && (
            <button
              type="button"
              onClick={() => {
                if (sidePanelOpen && sidePanelTab === 'history') {
                  setSidePanelOpen(false);
                } else {
                  setSidePanelOpen(true);
                  setSidePanelTab('history');
                  setTimeout(() => {
                    sidePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                  }, 60);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                sidePanelOpen && sidePanelTab === 'history'
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-light)] text-[var(--accent-primary)] dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>{language === 'lo' ? 'ປະຫວັດ' : 'History'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSidePanelOpen((open) => !open)}
            aria-label={sidePanelOpen ? 'Hide side panel' : 'Show side panel'}
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            {sidePanelOpen ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
          </button>

          {canEditContent && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              style={{ backgroundColor: 'var(--accent-primary)' }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{t.actions.saveDraft}</span>
            </button>
          )}
        </div>
      </div>

      {/* AI Side-by-Side Diff Review Modal */}
      {pendingAiSuggestion && (
        <div className="no-print bg-white dark:bg-[#1F2937] border-2 border-[var(--accent-primary)] rounded-2xl p-5 space-y-4 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[var(--accent-primary)]" />
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                {language === 'lo'
                  ? 'ປຽບທຽບເນື້ອໃນເດີມ ກັບ ຄຳແນະນຳຂອງ Gemini AI'
                  : 'Compare Original vs. Gemini AI Suggestion'}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingAiSuggestion(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200"
              >
                <X className="w-3.5 h-3.5" />
                <span>{language === 'lo' ? 'ປະຕິເສດ' : 'Reject'}</span>
              </button>
              <button
                type="button"
                onClick={acceptAiSuggestion}
                style={{ backgroundColor: 'var(--accent-primary)' }}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold text-white"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{language === 'lo' ? 'ຍອມຮັບ & ນຳໃຊ້' : 'Accept Suggestion'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 max-h-72 overflow-y-auto">
              <p className="font-bold text-gray-500 uppercase mb-2">
                {language === 'lo' ? 'ສະບັບປັດຈຸບັນ' : 'Current Original'}
              </p>
              <div
                className="prose prose-xs dark:prose-invert max-w-none"
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(pendingAiSuggestion.originalHtml),
                }}
              />
            </div>
            <div className="p-4 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 max-h-72 overflow-y-auto">
              <p className="font-bold text-[var(--accent-primary)] dark:text-emerald-400 uppercase mb-2">
                {language === 'lo' ? 'ຂໍ້ສະເໜີຈາກ Gemini AI' : 'Gemini AI Suggestion'}
              </p>
              <div
                className="prose prose-xs dark:prose-invert max-w-none"
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(pendingAiSuggestion.suggestedHtml),
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Editor OR A4 Preview */}
        <div className={`${sidePanelOpen ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-4`}>
          {viewMode === 'preview' ? (
            <div className="space-y-3">
              {/* Configurable A4 Margins Bar */}
              <div className="no-print bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-3 flex flex-wrap items-center gap-3 text-xs">
                <span className="font-semibold text-gray-700 dark:text-gray-200">
                  {language === 'lo' ? 'ຂອບເຈ້ຍ A4 (mm):' : 'A4 Margins (mm):'}
                </span>
                {(['topMm', 'rightMm', 'bottomMm', 'leftMm'] as const).map((side) => (
                  <label key={side} className="inline-flex items-center gap-1">
                    <span className="text-gray-500 capitalize">{side.replace('Mm', '')}:</span>
                    <input
                      type="number"
                      min={10}
                      max={50}
                      disabled={!canEditContent}
                      value={(docData.marginConfig || DEFAULT_A4_MARGINS)[side]}
                      onChange={(e) =>
                        setDocData((prev) => ({
                          ...prev,
                          marginConfig: {
                            ...(prev.marginConfig || DEFAULT_A4_MARGINS),
                            [side]: Math.max(10, Math.min(50, Number(e.target.value) || 20)),
                          },
                        }))
                      }
                      className="w-14 px-2 py-1 rounded-lg bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 tabular-nums"
                    />
                  </label>
                ))}
                <span className="ml-auto text-[11px] text-gray-500 dark:text-gray-400">
                  {language === 'lo'
                    ? 'ການສົ່ງອອກ PDF ໃຊ້ໜ້າຕ່າງພິມຂອງ Browser (Save as PDF)'
                    : 'PDF export uses browser Print → Save as PDF over A4 layout'}
                </span>
              </div>
              <A4DocumentPreview
                document={docData}
                margins={docData.marginConfig}
                immutableSnapshot={immutableSnapshot}
                snapshotProofVerified={snapshotProofVerified}
              />
            </div>
          ) : (
            <div className="space-y-4">
              {/* Required / Missing Field Warnings */}
              {(missingFields.length > 0 || aiWarnings.length > 0) && canEditContent && (
                <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl p-3.5 text-xs space-y-1">
                  <p className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      {language === 'lo'
                        ? 'ກວດສອບຂໍ້ມູນທີ່ຈຳເປັນກ່ອນສົ່ງອະນຸມັດ'
                        : 'Required / Missing Fields Check'}
                    </span>
                  </p>
                  {missingFields.length > 0 && (
                    <p className="text-amber-800 dark:text-amber-200">
                      {language === 'lo' ? 'ຊ່ອງທີ່ຍັງຂາດ: ' : 'Missing fields: '}
                      {missingFields.join(', ')}
                    </p>
                  )}
                  {aiWarnings.map((w, i) => (
                    <p key={i} className="text-amber-800 dark:text-amber-200">
                      • {w}
                    </p>
                  ))}
                </div>
              )}

              {/* Metadata Form */}
              <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4 md:p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      {t.aiStudio.subjectLabel}
                    </label>
                    <input
                      type="text"
                      disabled={!canEditContent}
                      value={docData.title}
                      onChange={(e) => {
                        dirtyRef.current = true;
                        setDocData({ ...docData, title: e.target.value });
                      }}
                      className="w-full px-3 py-2 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      {t.aiStudio.recipientLabel}
                    </label>
                    <input
                      type="text"
                      disabled={!canEditContent}
                      value={docData.recipient}
                      onChange={(e) => {
                        dirtyRef.current = true;
                        setDocData({ ...docData, recipient: e.target.value });
                      }}
                      className="w-full px-3 py-2 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                    {t.aiStudio.referencesLabel}
                  </label>
                  <input
                    type="text"
                    disabled={!canEditContent}
                    value={docData.references || ''}
                    onChange={(e) => {
                      dirtyRef.current = true;
                      setDocData({ ...docData, references: e.target.value });
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 disabled:opacity-60"
                  />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      {language === 'lo' ? 'ປະເພດ (21)' : 'Type (21)'}
                    </label>
                    <select
                      disabled={!canEditContent}
                      value={docData.docType}
                      onChange={(e) => setDocData({ ...docData, docType: e.target.value as DocumentType })}
                      className="w-full px-2.5 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    >
                      {DOCUMENT_TYPES.map((item) => (
                        <option key={item.id} value={item.id}>
                          {language === 'lo' ? item.nameLo : item.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      Language
                    </label>
                    <select
                      disabled={!canEditContent}
                      value={docData.language}
                      onChange={(e) => setDocData({ ...docData, language: e.target.value as DocumentLanguage })}
                      className="w-full px-2.5 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    >
                      <option value="lo">ລາວ (LO)</option>
                      <option value="en">English (EN)</option>
                      <option value="bilingual">Bilingual</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      Priority
                    </label>
                    <select
                      disabled={!canEditContent}
                      value={docData.priority}
                      onChange={(e) => setDocData({ ...docData, priority: e.target.value as DocumentPriority })}
                      className="w-full px-2.5 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    >
                      {Object.entries(t.priorities).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      Department
                    </label>
                    <select
                      disabled={!canEditContent}
                      value={docData.department}
                      onChange={(e) => {
                        const val = e.target.value;
                        const deptObj = LHSE_DEPARTMENTS.find((d) => d.lo === val || d.en === val);
                        setDocData({ ...docData, department: val, departmentId: deptObj?.id || 'GEN' });
                      }}
                      className="w-full px-2.5 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    >
                      {LHSE_DEPARTMENTS.map((d) => (
                        <option key={d.id} value={language === 'lo' ? d.lo : d.en}>
                          {language === 'lo' ? d.lo : d.en}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      {language === 'lo' ? 'ກຳນົດເວລາຕອບ/ສຳເລັດ' : 'Due Date (Optional)'}
                    </label>
                    <input
                      type="date"
                      disabled={!canEditContent}
                      value={docData.dueDate || ''}
                      onChange={(e) => {
                        dirtyRef.current = true;
                        setDocData({ ...docData, dueDate: e.target.value });
                      }}
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      {language === 'lo' ? 'ອາຍຸເກັບມ້ຽນ (ປີ)' : 'Retention Period (Years)'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      disabled={!canEditContent}
                      value={docData.retentionYears || 10}
                      onChange={(e) => {
                        dirtyRef.current = true;
                        setDocData({ ...docData, retentionYears: Number(e.target.value) || 10 });
                      }}
                      className="w-full px-3 py-2 rounded-xl text-xs font-tabular bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      {language === 'lo' ? 'ເອກະສານກ່ຽວຂ້ອງ (IDs)' : 'Related Document IDs'}
                    </label>
                    <input
                      type="text"
                      disabled={!canEditContent}
                      value={(docData.relatedDocumentIds || []).join(', ')}
                      onChange={(e) => {
                        dirtyRef.current = true;
                        setDocData({
                          ...docData,
                          relatedDocumentIds: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        });
                      }}
                      placeholder="doc_..., LHSE-..."
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 disabled:opacity-60"
                    />
                  </div>
                </div>

                {docData.priority === 'confidential' && canEditContent && (
                  <label className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300 pt-1">
                    <input
                      type="checkbox"
                      checked={Boolean(docData.confidentialAiApproved)}
                      onChange={(e) =>
                        setDocData({ ...docData, confidentialAiApproved: e.target.checked })
                      }
                    />
                    <span>
                      {language === 'lo'
                        ? 'ອະນຸຍາດການປະມວນຜົນເອກະສານລັບດ້ວຍ Gemini AI (ຕາມນະໂຍບາຍອົງກອນ)'
                        : 'Organizational authorization granted for Gemini AI processing of this confidential document'}
                    </span>
                  </label>
                )}
              </div>

              {complianceNotes.length > 0 && (
                <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-4 text-xs space-y-1.5">
                  <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                    Gemini Compliance Observations
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-emerald-900 dark:text-emerald-200">
                    {complianceNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              <RichTextEditor
                value={docData.contentHtml}
                onChange={(html) => {
                  dirtyRef.current = true;
                  setDocData((prev) => ({ ...prev, contentHtml: html }));
                }}
                editable={canEditContent}
                onAiRefine={handleAiRefine}
                aiLoading={aiLoading}
                autosaveLabel={autosaveStatus}
              />
            </div>
          )}
        </div>

        {/* Right Sticky Side Panel: Workflow Routing, Revisions, Attachments & Real-Time History */}
        {sidePanelOpen && (
          <aside
            ref={sidePanelRef}
            aria-label={language === 'lo' ? 'ແຖບຂ້າງຂັ້ນຕອນ ແລະ ປະຫວັດ' : 'Workflow & History Side Panel'}
            className="no-print lg:col-span-4 lg:sticky lg:top-20 space-y-4"
          >
            {/* Side Panel Switcher */}
            <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-1.5 grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setSidePanelTab('workflow')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  sidePanelTab === 'workflow'
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{language === 'lo' ? 'ຂັ້ນຕອນ & ໄຟລ໌' : 'Workflow'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSidePanelTab('history')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  sidePanelTab === 'history'
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>{language === 'lo' ? 'ປະຫວັດສົດ' : 'History'}</span>
              </button>
            </div>

            {sidePanelTab === 'history' ? (
              isNew ? (
                <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-6 text-center space-y-2">
                  <History className="w-7 h-7 text-gray-400 mx-auto" />
                  <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                    {language === 'lo'
                      ? 'ຍັງບໍ່ມີປະຫວັດເອກະສານ'
                      : 'History Begins After Saving'}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {language === 'lo'
                      ? 'ກະລຸນາບັນທຶກສະບັບຮ່າງກ່ອນ ເພື່ອຕິດຕາມປະຫວັດການແກ້ໄຂ ແລະ ອະນຸມັດແບບສົດ.'
                      : 'Save this draft to start recording a real-time timeline of edits, approvals, and status transitions.'}
                  </p>
                </div>
              ) : (
                <DocumentHistory
                  documentId={docData.id}
                  maxHeightClassName="max-h-[calc(100vh-17rem)] overflow-y-auto pr-1"
                />
              )
            ) : (
              <>
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>{language === 'lo' ? 'ຂັ້ນຕອນອະນຸມັດ (13 ສະຖານະ)' : 'Workflow & Signing'}</span>
            </h3>

            {!isNew && isEditableStatus(docData.status) && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                    {language === 'lo' ? 'ມອບໝາຍຜູ້ກວດສອບ' : 'Assign Reviewer'}
                  </label>
                  <select
                    value={selectedReviewerId}
                    onChange={(e) => setSelectedReviewerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                  >
                    <option value="">{profile?.displayName} (Default)</option>
                    {directory.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                    {language === 'lo' ? 'ມອບໝາຍຜູ້ລົງນາມ (Executive)' : 'Assign Executive Signatory'}
                  </label>
                  <select
                    value={selectedApproverId}
                    onChange={(e) => setSelectedApproverId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                  >
                    <option value="">{language === 'lo' ? 'ຄະນະບໍລິຫານ / ຜູ້ອຳນວຍການ' : 'Any Executive / Admin'}</option>
                    {directory
                      .filter((u) => u.role === 'executive' || u.role === 'admin')
                      .map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.displayName} ({u.role})
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            )}

            {/* Dynamic Workflow Transition Buttons */}
            {!isNew && availableTransitions.length > 0 && (
              <div className="space-y-2">
                {availableTransitions.map((rule) => {
                  const isNegative =
                    rule.to === 'returned_for_revision' ||
                    rule.to === 'rejected' ||
                    rule.to === 'revoked';
                  return (
                    <button
                      key={`${rule.from}-${rule.to}`}
                      type="button"
                      disabled={saving}
                      onClick={() => handleTransition(rule)}
                      style={isNegative ? undefined : { backgroundColor: 'var(--accent-primary)' }}
                      className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-opacity disabled:opacity-50 ${
                        isNegative
                          ? 'text-red-600 border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/30'
                          : 'text-white hover:opacity-95'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{language === 'lo' ? rule.labelLo : rule.labelEn}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {!isNew && docData.status === 'draft' && canEditContent && (
              <button
                type="button"
                onClick={handleDelete}
                className="w-full py-2 px-4 rounded-xl text-xs font-medium text-red-600 border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center gap-2"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.actions.deleteDraft}</span>
              </button>
            )}

            {docData.signatureHash && (
              <div className="pt-3 border-t border-gray-100 dark:border-gray-800 text-xs space-y-1">
                <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                  HMAC-SHA256 Integrity Proof Verified
                </p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  {docData.signedByName || docData.approverName} · {docData.signedAt}
                </p>
                <p className="font-tabular text-[11px] text-gray-400 break-all">
                  {docData.qrVerifyToken}
                </p>
                <p className="text-[10px] text-gray-400 italic">
                  {language === 'lo'
                    ? 'ລະບົບຢັ້ງຢືນຄວາມຖືກຕ້ອງພາຍໃນ (HMAC Proof), ບໍ່ແມ່ນໃບຢັ້ງຢືນ PKI ທາງກົດໝາຍ.'
                    : 'Internal HMAC-SHA256 integrity proof (distinct from qualified PKI certificate).'}
                </p>
              </div>
            )}
          </div>

          {/* Revision Snapshots */}
          {!isNew && revisions.length > 0 && (
            <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <History className="w-4 h-4 text-[var(--accent-primary)]" />
                <span>{language === 'lo' ? 'ສະບັບບັນທຶກ (Revisions)' : 'Saved Revisions'}</span>
              </h3>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {revisions.map((rev) => (
                  <div key={rev.id} className="text-xs py-1.5 border-b border-gray-100 dark:border-gray-800 last:border-0 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-800 dark:text-gray-200">
                        v{rev.version} · {rev.savedByName}
                      </p>
                      <p className="text-[11px] text-gray-400 truncate">{rev.summary}</p>
                    </div>
                    {canEditContent && (
                      <button
                        type="button"
                        onClick={() =>
                          setDocData((prev) => ({
                            ...prev,
                            title: rev.title,
                            contentHtml: rev.contentHtml,
                          }))
                        }
                        className="text-[11px] font-medium text-[var(--accent-primary)] hover:underline shrink-0"
                      >
                        {language === 'lo' ? 'ກູ້ຄືນ' : 'Restore'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Secure Attachments Metadata */}
          {!isNew && (
            <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>{language === 'lo' ? 'ເອກະສານແນບ' : 'Attachments'}</span>
                </h3>
                {canEditContent && (
                  <label className="text-xs font-semibold text-[var(--accent-primary)] cursor-pointer hover:underline">
                    + Add
                    <input type="file" className="hidden" onChange={handleAttachmentUpload} />
                  </label>
                )}
              </div>
              {attachments.length === 0 ? (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {language === 'lo' ? 'ບໍ່ມີໄຟລ໌ແນບ' : 'No attachments linked'}
                </p>
              ) : (
                <div className="space-y-2">
                  {attachments.map((att) => (
                    <div key={att.id} className="text-xs py-1.5 border-b border-gray-100 dark:border-gray-800 last:border-0">
                      <p className="font-medium text-gray-800 dark:text-gray-200 truncate">{att.fileName}</p>
                      <p className="text-[11px] text-gray-400 font-tabular">
                        {(att.fileSize / 1024).toFixed(1)} KB · SHA256 {att.checksum.slice(0, 12)}...
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

            {!isNew && (
              <button
                type="button"
                onClick={() => setSidePanelTab('history')}
                className="w-full bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 hover:border-[var(--accent-primary)] rounded-2xl p-4 flex items-center justify-between text-xs font-semibold text-gray-800 dark:text-gray-100 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <History className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>
                    {language === 'lo'
                      ? 'ເປີດໄທມ໌ໄລນ໌ປະຫວັດ ແລະ ການອະນຸມັດແບບສົດ'
                      : 'Open Real-Time Edit & Approval Timeline'}
                  </span>
                </span>
                <span className="text-[var(--accent-primary)]">→</span>
              </button>
            )}
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
