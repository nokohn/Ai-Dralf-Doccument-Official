import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  FilePenLine,
  Hash,
  Paperclip,
  Printer,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { A4DocumentPreview } from '../components/A4DocumentPreview';
import { DocumentHistory } from '../components/DocumentHistory';
import { RichTextEditor } from '../components/RichTextEditor';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import {
  createNotification,
  documentRepo,
  listUserDirectory,
} from '../repositories/DocumentRepository';
import { requestAiRefine, requestSignHash, type RefineAction } from '../services/aiClient';
import {
  LHSE_DEPARTMENTS,
  type DocumentAttachment,
  type DocumentLanguage,
  type DocumentPriority,
  type DocumentType,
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
  const { profile } = useAuth();
  const { language, t } = useTheme();

  const isNew = !id || id === 'new';
  const templateState = location.state as {
    template?: {
      docType: DocumentType;
      department: string;
      defaultRecipient: string;
      structureHtml: string;
      nameLo: string;
      nameEn: string;
    };
  } | null;

  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [complianceNotes, setComplianceNotes] = useState<string[]>([]);

  const [docData, setDocData] = useState<OfficialDocument>(() => ({
    id: isNew ? `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}` : id || '',
    docNumber: `${String(Math.floor(100 + Math.random() * 899))}/ລຖລ`,
    title: templateState?.template?.nameLo || '',
    titleEn: templateState?.template?.nameEn || '',
    docType: templateState?.template?.docType || 'official_letter',
    language: 'lo',
    department: templateState?.template?.department || profile?.department || LHSE_DEPARTMENTS[0].lo,
    recipient: templateState?.template?.defaultRecipient || '',
    contentHtml: templateState?.template?.structureHtml || '<p></p>',
    summary: '',
    status: 'draft',
    priority: 'normal',
    ownerId: profile?.uid || '',
    ownerName: profile?.displayName || '',
    reviewerId: '',
    reviewerName: '',
    approverId: '',
    approverName: '',
    signatureHash: '',
    signedAt: '',
    registryCode: '',
    qrVerifyToken: '',
    tags: [],
    aiAssisted: false,
  }));

  const [attachments, setAttachments] = useState<DocumentAttachment[]>([]);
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
          const files = await documentRepo.listAttachments(id);
          if (active) {
            setDocData(loaded);
            setSelectedReviewerId(loaded.reviewerId || '');
            setSelectedApproverId(loaded.approverId || '');
            setAttachments(files);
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

  const canEditContent =
    (isNew || docData.status === 'draft' || docData.status === 'rejected') &&
    (!profile || docData.ownerId === profile.uid || profile.role === 'admin' || isNew);

  const isPrivilegedReviewer =
    profile?.role === 'reviewer' || profile?.role === 'executive' || profile?.role === 'admin';
  const isExecutive = profile?.role === 'executive' || profile?.role === 'admin';

  const handleSave = async () => {
    if (!profile) return;
    if (!docData.title.trim()) {
      await showErrorAlert(
        language === 'lo' ? 'ກະລຸນາປ້ອນຫົວຂໍ້' : 'Title Required',
        language === 'lo' ? 'ກະລຸນາປ້ອນເລື່ອງເອກະສານກ່ອນບັນທຶກ' : 'Please enter a document subject before saving.'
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
        await onRefresh();
        await showSuccessToast(language === 'lo' ? 'ບັນທຶກສຳເລັດ' : 'Draft saved');
        navigate(`/documents/${docData.id}`, { replace: true });
      } else {
        await documentRepo.updateDraftContent(
          docData.id,
          {
            title: docData.title,
            titleEn: docData.titleEn,
            docType: docData.docType,
            language: docData.language,
            department: docData.department,
            recipient: docData.recipient,
            contentHtml: docData.contentHtml,
            summary: docData.summary,
            priority: docData.priority,
            tags: docData.tags,
            aiAssisted: docData.aiAssisted,
          },
          {
            actorId: profile.uid,
            actorName: profile.displayName,
            currentStatus: docData.status,
            action: docData.aiAssisted ? 'AI_REFINE' : 'EDIT_CONTENT',
            comment: `${docData.title}`,
          }
        );
        await onRefresh();
        await showSuccessToast(language === 'lo' ? 'ອັບເດດສະບັບຮ່າງແລ້ວ' : 'Draft updated');
      }
    } catch (error) {
      await showErrorAlert('Save Failed', error instanceof Error ? error.message : 'Unable to save document.');
    } finally {
      setSaving(false);
    }
  };

  const handleAiRefine = async (action: RefineAction) => {
    if (!docData.contentHtml.trim() || docData.contentHtml === '<p></p>') {
      await showErrorAlert(
        language === 'lo' ? 'ບໍ່ມີເນື້ອໃນ' : 'Empty Document',
        language === 'lo' ? 'ກະລຸນາພິມເນື້ອໃນກ່ອນໃຊ້ AI' : 'Please write some text before running AI refinement.'
      );
      return;
    }
    setAiLoading(true);
    try {
      const result = await requestAiRefine({
        action,
        contentHtml: docData.contentHtml,
        language: docData.language,
      });
      setDocData((prev) => ({
        ...prev,
        contentHtml: action === 'summarize' ? prev.contentHtml : result.contentHtml,
        summary: result.summary || prev.summary,
        aiAssisted: true,
      }));
      if (result.complianceNotes && result.complianceNotes.length > 0) {
        setComplianceNotes(result.complianceNotes);
      }
      await showSuccessToast(language === 'lo' ? 'AI ປະມວນຜົນສຳເລັດ' : 'AI refinement complete');
    } catch (error) {
      await showErrorAlert('AI Error', error instanceof Error ? error.message : 'AI refinement failed');
    } finally {
      setAiLoading(false);
    }
  };

  const handleWorkflowTransition = async (
    nextStatus: OfficialDocument['status'],
    actionName: string,
    requiresComment = false
  ) => {
    if (!profile || isNew) return;

    let comment = '';
    if (requiresComment) {
      const input = await showCommentPrompt({
        title: t.actions.reject,
        inputLabel: language === 'lo' ? 'ເຫດຜົນການສົ່ງກັບແກ້ໄຂ' : 'Revision Feedback',
        placeholder: language === 'lo' ? 'ລະບຸສິ່ງທີ່ຕ້ອງແກ້ໄຂ...' : 'Specify required revisions...',
        confirmText: t.actions.reject,
        cancelText: t.actions.cancel,
        required: true,
      });
      if (input === null) return;
      comment = input;
    } else {
      const confirmed = await showConfirmDialog({
        title: t.statuses[nextStatus],
        text: `${docData.title}`,
        confirmText: language === 'lo' ? 'ຢືນຢັນ' : 'Confirm',
        cancelText: t.actions.cancel,
      });
      if (!confirmed) return;
    }

    setSaving(true);
    try {
      const reviewerEntry = directory.find((u) => u.uid === selectedReviewerId);
      const approverEntry = directory.find((u) => u.uid === selectedApproverId);

      const patch: Partial<OfficialDocument> & { status: OfficialDocument['status'] } = {
        status: nextStatus,
      };

      if (nextStatus === 'pending_review') {
        patch.reviewerId = reviewerEntry?.uid || profile.uid;
        patch.reviewerName = reviewerEntry?.displayName || profile.displayName;
        patch.approverId = approverEntry?.uid || '';
        patch.approverName = approverEntry?.displayName || '';
      } else if (nextStatus === 'pending_approval') {
        patch.reviewerId = docData.reviewerId || profile.uid;
        patch.reviewerName = docData.reviewerName || profile.displayName;
        patch.approverId = approverEntry?.uid || profile.uid;
        patch.approverName = approverEntry?.displayName || profile.displayName;
      } else if (nextStatus === 'approved') {
        const signResult = await requestSignHash({
          documentId: docData.id,
          docNumber: docData.docNumber,
          title: docData.title,
          contentHtml: docData.contentHtml,
        });
        patch.approverId = profile.uid;
        patch.approverName = profile.displayName;
        patch.signatureHash = signResult.signatureHash;
        patch.signedAt = signResult.signedAt;
        patch.qrVerifyToken = signResult.qrVerifyToken;
      } else if (nextStatus === 'registered') {
        const year = new Date().getFullYear();
        const code = `LHSE-${year}-${String(Math.floor(1000 + Math.random() * 8999))}`;
        patch.registryCode = code;
        patch.qrVerifyToken = docData.qrVerifyToken || `LHSE-REG-${code}`;
      }

      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await documentRepo.transitionStatus(docData.id, patch, {
        id: logId,
        documentId: docData.id,
        action: actionName,
        actorId: profile.uid,
        actorName: profile.displayName,
        fromStatus: docData.status,
        toStatus: nextStatus,
        comment: comment || `${actionName} -> ${nextStatus}`,
      });

      const targetRecipient =
        nextStatus === 'pending_review'
          ? patch.reviewerId
          : nextStatus === 'pending_approval'
          ? patch.approverId
          : docData.ownerId;

      if (targetRecipient && targetRecipient !== profile.uid) {
        await createNotification({
          id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          recipientId: targetRecipient,
          documentId: docData.id,
          docTitle: docData.title,
          type:
            nextStatus === 'pending_review'
              ? 'review_requested'
              : nextStatus === 'pending_approval'
              ? 'approval_requested'
              : nextStatus === 'approved'
              ? 'approved'
              : nextStatus === 'rejected'
              ? 'rejected'
              : 'registered',
          messageLo: `ເອກະສານ "${docData.title}" ປ່ຽນສະຖານະເປັນ ${t.statuses[nextStatus]}`,
          messageEn: `Document "${docData.title}" moved to ${t.statuses[nextStatus]}`,
          read: false,
        });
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
            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
              <span className="font-tabular font-semibold">{docData.registryCode || docData.docNumber}</span>
              <span>·</span>
              <span className="font-semibold text-[var(--accent-primary)] dark:text-emerald-400">
                {t.statuses[docData.status]}
              </span>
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
            onClick={() => exportDocumentToDocx(docData)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.actions.exportDocx}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setViewMode('preview');
              setTimeout(() => window.print(), 150);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t.actions.printPdf}</span>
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

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Editor OR A4 Preview */}
        <div className="lg:col-span-8 space-y-4">
          {viewMode === 'preview' ? (
            <A4DocumentPreview document={docData} />
          ) : (
            <div className="space-y-4">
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
                      onChange={(e) => setDocData({ ...docData, title: e.target.value })}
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
                      onChange={(e) => setDocData({ ...docData, recipient: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      Type
                    </label>
                    <select
                      disabled={!canEditContent}
                      value={docData.docType}
                      onChange={(e) => setDocData({ ...docData, docType: e.target.value as DocumentType })}
                      className="w-full px-2.5 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    >
                      {Object.entries(t.docTypes).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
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
                      onChange={(e) => setDocData({ ...docData, department: e.target.value })}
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
              </div>

              {/* AI Compliance Notes (if generated) */}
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

              {/* Tiptap Rich Text Editor */}
              <RichTextEditor
                value={docData.contentHtml}
                onChange={(html) => setDocData((prev) => ({ ...prev, contentHtml: html }))}
                editable={canEditContent}
                onAiRefine={handleAiRefine}
                aiLoading={aiLoading}
              />
            </div>
          )}
        </div>

        {/* Right: Workflow Routing, Attachments & Audit Trail */}
        <div className="no-print lg:col-span-4 space-y-4">
          {/* Workflow Actions Card */}
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>{language === 'lo' ? 'ຂັ້ນຕອນການອະນຸມັດ' : 'Approval Workflow'}</span>
            </h3>

            {!isNew && (docData.status === 'draft' || docData.status === 'rejected') && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                    {language === 'lo' ? 'ຜູ້ກວດສອບ' : 'Assign Reviewer'}
                  </label>
                  <select
                    value={selectedReviewerId}
                    onChange={(e) => setSelectedReviewerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                  >
                    <option value="">{profile?.displayName} (Self / Default)</option>
                    {directory.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleWorkflowTransition('pending_review', 'SUBMIT_REVIEW')}
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{t.actions.submitReview}</span>
                  </button>

                  {docData.status === 'draft' && (
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="w-full py-2 px-4 rounded-xl text-xs font-medium text-red-600 border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center gap-2"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t.actions.deleteDraft}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {!isNew && docData.status === 'pending_review' && isPrivilegedReviewer && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleWorkflowTransition('pending_approval', 'FORWARD_APPROVAL')}
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t.actions.forwardApproval}</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleWorkflowTransition('rejected', 'RETURN_REVISION', true)}
                  className="w-full py-2 px-4 rounded-xl text-xs font-medium text-red-600 border border-red-200 dark:border-red-900/50 flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.actions.reject}</span>
                </button>
              </div>
            )}

            {!isNew && docData.status === 'pending_approval' && isExecutive && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleWorkflowTransition('approved', 'APPROVE_AND_SIGN')}
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t.actions.approveSign}</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleWorkflowTransition('rejected', 'RETURN_REVISION', true)}
                  className="w-full py-2 px-4 rounded-xl text-xs font-medium text-red-600 border border-red-200 dark:border-red-900/50 flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.actions.reject}</span>
                </button>
              </div>
            )}

            {!isNew && docData.status === 'approved' && isPrivilegedReviewer && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleWorkflowTransition('registered', 'ASSIGN_REGISTRY')}
                style={{ backgroundColor: 'var(--accent-primary)' }}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2"
              >
                <Hash className="w-3.5 h-3.5" />
                <span>{t.actions.registerDoc}</span>
              </button>
            )}

            {!isNew && docData.status === 'registered' && isPrivilegedReviewer && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleWorkflowTransition('archived', 'ARCHIVE_RECORD')}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold border border-gray-300 dark:border-gray-600 text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                {t.actions.archiveDoc}
              </button>
            )}

            {docData.signatureHash && (
              <div className="pt-3 border-t border-gray-100 dark:border-gray-800 text-xs space-y-1">
                <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Digital Signature Verified
                </p>
                <p className="text-gray-500 dark:text-gray-400">
                  {docData.approverName} · {docData.signedAt}
                </p>
                <p className="font-tabular text-[11px] text-gray-400 break-all">
                  {docData.qrVerifyToken}
                </p>
              </div>
            )}
          </div>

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

          {/* Live Document History Timeline */}
          {!isNew && <DocumentHistory documentId={docData.id} />}
        </div>
      </div>
    </div>
  );
}
