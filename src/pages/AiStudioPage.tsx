import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import DOMPurify from 'dompurify';
import JSZip from 'jszip';
import { z } from 'zod';
import {
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Printer,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import { A4DocumentPreview } from '../components/A4DocumentPreview';
import { RichTextEditor } from '../components/RichTextEditor';
import { DOCUMENT_TYPES, DOCUMENT_TYPE_IDS } from '../config/documentTypes';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { documentRepo, listTemplates } from '../repositories/DocumentRepository';
import { requestAiDraft, requestAiRefine, type RefineAction } from '../services/aiClient';
import {
  LHSE_DEPARTMENTS,
  type DocumentTemplate,
  type OfficialDocument,
} from '../types/document';
import { exportDocumentToDocx } from '../utils/exportDocx';
import { showConfirmDialog, showErrorAlert, showSuccessToast } from '../utils/swal';

const aiDraftFormSchema = z.object({
  docType: z.enum(DOCUMENT_TYPE_IDS),
  language: z.enum(['lo', 'en', 'bilingual']),
  department: z.string().min(1),
  recipient: z.string().max(250),
  references: z.string().max(2000),
  subject: z.string().min(3, 'Please enter a document subject').max(300),
  keyPoints: z.string().min(10, 'Provide at least 10 characters of key points').max(8000),
  priority: z.enum(['normal', 'urgent', 'confidential']),
  confidentialAiApproved: z.boolean(),
  tone: z.enum(['formal', 'executive', 'urgent']),
});

type AiDraftFormValues = z.infer<typeof aiDraftFormSchema>;

interface AiProposal {
  action: RefineAction;
  actionLabel: string;
  proposedHtml: string;
  summary?: string;
  complianceNotes?: string[];
  missingFieldsWarnings?: string[];
  targetSelection?: string;
  modelUsed: string;
}

interface AiUsageSnapshot {
  modelUsed: string;
  promptTokens: number;
  candidateTokens: number;
  totalTokens: number;
}

async function extractTextFromReferenceFile(file: File): Promise<string> {
  if (file.name.toLowerCase().endsWith('.docx')) {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const xmlFile = zip.file('word/document.xml');
    if (!xmlFile) return '';
    const xmlText = await xmlFile.async('string');
    return xmlText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 6000);
  }
  const text = await file.text();
  return text.slice(0, 6000);
}

export function AiStudioPage({ onCreated }: { onCreated: () => Promise<void> }) {
  const { profile } = useAuth();
  const { language, t } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state || {}) as {
    template?: DocumentTemplate;
    prefill?: {
      docType?: (typeof DOCUMENT_TYPE_IDS)[number];
      subject?: string;
      recipient?: string;
      department?: string;
      contentHtml?: string;
      templateId?: string;
      templateVersion?: number;
    };
  };

  // Layout panels
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [mobileTab, setMobileTab] = useState<'input' | 'editor' | 'assistant'>('input');

  // Templates & reference files
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [referenceFileName, setReferenceFileName] = useState('');
  const [referenceDocText, setReferenceDocText] = useState('');

  // Draft canvas state
  const [draftDocId, setDraftDocId] = useState<string | null>(null);
  const [draftVersion, setDraftVersion] = useState<number>(1);
  const [draftDocNumber, setDraftDocNumber] = useState<string>('');
  const [draftTitle, setDraftTitle] = useState<string>('');
  const [draftTitleEn, setDraftTitleEn] = useState<string>('');
  const [draftContentHtml, setDraftContentHtml] = useState<string>('');
  const [draftSummary, setDraftSummary] = useState<string>('');
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [missingWarnings, setMissingWarnings] = useState<string[]>([]);
  const [centerMode, setCenterMode] = useState<'edit' | 'preview'>('edit');
  const [previewZoom, setPreviewZoom] = useState<75 | 90 | 100 | 115>(90);
  const [autosaveStatus, setAutosaveStatus] = useState<string>('');

  // AI execution & assistant state
  const [generating, setGenerating] = useState(false);
  const [aiWorking, setAiWorking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [customInstruction, setCustomInstruction] = useState('');
  const [proposal, setProposal] = useState<AiProposal | null>(null);
  const [lastUsage, setLastUsage] = useState<AiUsageSnapshot | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const storageKey = `lhse_studio_v3_draft_${profile?.uid || 'anon'}`;

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    getValues,
    formState: { errors },
  } = useForm<AiDraftFormValues>({
    resolver: zodResolver(aiDraftFormSchema),
    defaultValues: {
      docType: locationState.prefill?.docType || locationState.template?.docType || 'official_letter',
      language: 'lo',
      department:
        locationState.prefill?.department ||
        locationState.template?.department ||
        profile?.department ||
        LHSE_DEPARTMENTS[0].lo,
      recipient: locationState.prefill?.recipient || locationState.template?.defaultRecipient || '',
      references: '',
      subject: locationState.prefill?.subject || '',
      keyPoints: '',
      priority: 'normal',
      confidentialAiApproved: false,
      tone: 'formal',
    },
  });

  const priorityVal = watch('priority');
  const selectedType = watch('docType');
  const docLanguageVal = watch('language');
  const departmentVal = watch('department');
  const recipientVal = watch('recipient');
  const referencesVal = watch('references');
  const subjectVal = watch('subject');
  const confidentialApprovedVal = watch('confidentialAiApproved');
  const selectedTypeDef = DOCUMENT_TYPES.find((d) => d.id === selectedType) || DOCUMENT_TYPES[0];

  const selectedTemplate = useMemo(
    () => templates.find((tpl) => tpl.id === selectedTemplateId) || null,
    [templates, selectedTemplateId]
  );

  // Load templates & optional prefill / local autosave
  useEffect(() => {
    listTemplates()
      .then((list) => setTemplates(list.filter((item) => item.published !== false && !item.archived)))
      .catch(() => {});

    if (locationState.prefill?.contentHtml) {
      setDraftTitle(locationState.prefill.subject || '');
      setDraftContentHtml(locationState.prefill.contentHtml);
      if (locationState.prefill.templateId) {
        setSelectedTemplateId(locationState.prefill.templateId);
      }
      setMobileTab('editor');
      return;
    }

    if (locationState.template) {
      setSelectedTemplateId(locationState.template.id);
      setDraftTitle(locationState.template.nameLo);
      setDraftTitleEn(locationState.template.nameEn);
      setDraftContentHtml(locationState.template.structureHtml);
      setMobileTab('editor');
      return;
    }

    try {
      const savedRaw = localStorage.getItem(storageKey);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as {
          title?: string;
          titleEn?: string;
          contentHtml?: string;
          summary?: string;
          subject?: string;
        };
        if (parsed.contentHtml && !draftContentHtml) {
          setDraftTitle(parsed.title || '');
          setDraftTitleEn(parsed.titleEn || '');
          setDraftContentHtml(parsed.contentHtml);
          setDraftSummary(parsed.summary || '');
          if (parsed.subject) setValue('subject', parsed.subject);
          setAutosaveStatus(language === 'lo' ? 'ກູ້ຄືນສະບັບຮ່າງລ່າສຸດແລ້ວ' : 'Restored local draft');
        }
      }
    } catch {
      // Ignore invalid local storage payload
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Local autosave on canvas edits
  useEffect(() => {
    if (!draftContentHtml && !draftTitle) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            title: draftTitle,
            titleEn: draftTitleEn,
            contentHtml: draftContentHtml,
            summary: draftSummary,
            subject: subjectVal,
            savedAt: new Date().toISOString(),
          })
        );
        const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        setAutosaveStatus(language === 'lo' ? `ບັນທຶກອັດຕະໂນມັດ ${now}` : `Autosaved ${now}`);
      } catch {
        // Ignore storage quota errors
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [draftTitle, draftTitleEn, draftContentHtml, draftSummary, subjectVal, storageKey, language]);

  const quickPresets = [
    {
      labelLo: 'ໜັງສືສະເໜີແຜນການລົງທຶນ',
      labelEn: 'Energy Investment Proposal',
      docType: 'proposal' as const,
      subject: 'ຂໍອະນຸມັດແຜນການສຶກສາຄວາມເປັນໄປໄດ້ໂຄງການພະລັງງານສະອາດ 2026',
      recipient: 'ທ່ານ ຜູ້ອຳນວຍການໃຫຍ່ LHSE',
      references: 'ແຜນຍຸດທະສາດພັດທະນາພະລັງງານແຫ່ງຊາດ 2026-2030',
      keyPoints:
        'ສະເໜີຂໍອະນຸມັດດຳເນີນການສຶກສາຄວາມເປັນໄປໄດ້ດ້ານເຕັກນິກ ແລະ ການເງິນ ສຳລັບໂຄງການພະລັງງານແສງຕາເວັນ ແລະ ພະລັງງານນ້ຳຂະໜາດກາງ.',
    },
    {
      labelLo: 'ໜັງສືເຊີນປະຊຸມຄະນະບໍລິຫານ',
      labelEn: 'Executive Meeting Invitation',
      docType: 'meeting_invitation' as const,
      subject: 'ຂໍເຊີນເຂົ້າຮ່ວມກອງປະຊຸມທົບທວນຜົນການດຳເນີນງານໄຕມາດ IV',
      recipient: 'ຄະນະບໍລິຫານ ແລະ ຫົວໜ້າພະແນກ LHSE',
      references: 'ແຜນປະຊຸມປະຈຳໄຕມາດຂອງ ລຖລ',
      keyPoints:
        'ເຊີນເຂົ້າຮ່ວມກອງປະຊຸມທົບທວນຜົນການດຳເນີນງານໄຕມາດ IV, ການຕິດຕາມລາຍຮັບເງິນປັນຜົນ ແລະ ແຜນງານປີຕໍ່ໄປ.',
    },
    {
      labelLo: 'ຂໍ້ຕົກລົງແຕ່ງຕັ້ງຄະນະຮັບຜິດຊອບ',
      labelEn: 'Executive Decision',
      docType: 'decision' as const,
      subject: 'ຂໍ້ຕົກລົງວ່າດ້ວຍການແຕ່ງຕັ້ງຄະນະກຳມະການຫັນເປັນດິຈິຕອນ LHSE',
      recipient: 'ບັນດາພະແນກ ແລະ ພະນັກງານທຸກພາກສ່ວນ',
      references: 'ກົດລະບຽບບໍລິຫານພາຍໃນຂອງ ບໍລິສັດ ລັດວິສາຫະກິດ ຖືຮຸ້ນລາວ',
      keyPoints:
        'ແຕ່ງຕັ້ງຄະນະຮັບຜິດຊອບຄຸ້ມຄອງລະບົບເອກະສານອັດສະລິຍະ LHSE Smart Document AI V3.0 ແລະ ກຳນົດພາລະບົດບາດແຕ່ລະພາກສ່ວນ.',
    },
  ];

  const handleApplyTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tpl = templates.find((item) => item.id === templateId);
    if (!tpl) return;
    setValue('docType', tpl.docType);
    if (tpl.department) setValue('department', tpl.department);
    if (tpl.defaultRecipient) setValue('recipient', tpl.defaultRecipient);
    if (!getValues('subject')) setValue('subject', language === 'lo' ? tpl.nameLo : tpl.nameEn);
    setDraftTitle(tpl.nameLo);
    setDraftTitleEn(tpl.nameEn);
    setDraftContentHtml(tpl.structureHtml);
    setMobileTab('editor');
  };

  const handleReferenceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const extracted = await extractTextFromReferenceFile(file);
      setReferenceFileName(file.name);
      setReferenceDocText(extracted);
      await showSuccessToast(
        language === 'lo' ? `ໂຫຼດເອກະສານອ້າງອີງ "${file.name}" ແລ້ວ` : `Loaded reference "${file.name}"`
      );
    } catch {
      await showErrorAlert('File Error', 'Unable to extract reference text from file.');
    }
    e.target.value = '';
  };

  const cancelOngoingAiRequest = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setGenerating(false);
    setAiWorking(false);
  };

  const onSubmitGenerate = async (values: AiDraftFormValues) => {
    if (!profile) return;
    if (values.priority === 'confidential' && !values.confidentialAiApproved) {
      await showErrorAlert(
        language === 'lo' ? 'ຕ້ອງຢືນຢັນສິດເອກະສານລັບ' : 'Confidential Authorization Required',
        language === 'lo'
          ? 'ກະລຸນາໝາຍຕິກຢືນຢັນການອະນຸຍາດຈາກອົງກອນກ່ອນສົ່ງເອກະສານລັບໄປປະມວນຜົນດ້ວຍ AI.'
          : 'Please confirm organizational authorization before sending confidential documents to Gemini AI.'
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setGenerating(true);
    setProposal(null);

    try {
      const draft = await requestAiDraft(
        {
          docType: values.docType,
          language: values.language,
          department: values.department,
          recipient: values.recipient,
          subject: values.subject,
          keyPoints: values.keyPoints,
          references: values.references,
          referenceDocumentText: referenceDocText || undefined,
          templateStructureHtml: selectedTemplate?.structureHtml || undefined,
          priority: values.priority,
          confidentialAiApproved: values.confidentialAiApproved,
          tone: values.tone,
        },
        { signal: controller.signal }
      );

      setDraftTitle(draft.title || values.subject);
      setDraftTitleEn(draft.titleEn || values.subject);
      setDraftContentHtml(draft.contentHtml);
      setDraftSummary(draft.summary);
      setDraftTags(draft.suggestedTags || []);
      setMissingWarnings(draft.missingFieldsWarnings || []);
      if (draft.usage) {
        setLastUsage({
          modelUsed: draft.modelUsed,
          ...draft.usage,
        });
      }
      setCenterMode('edit');
      setMobileTab('editor');
      await showSuccessToast(
        language === 'lo'
          ? 'AI ຮ່າງເອກະສານລົງໃນພື້ນທີ່ແກ້ໄຂແລ້ວ'
          : 'Draft loaded into live A4 workspace'
      );
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') {
        await showSuccessToast(language === 'lo' ? 'ຍົກເລີກຄຳຂໍ AI ແລ້ວ' : 'AI request cancelled');
      } else {
        await showErrorAlert(
          language === 'lo' ? 'ການຮ່າງດ້ວຍ AI ຂັດຂ້ອງ' : 'AI Generation Failed',
          error instanceof Error ? error.message : 'Unable to generate AI draft.'
        );
      }
    } finally {
      abortRef.current = null;
      setGenerating(false);
    }
  };

  const runAssistantRefine = async (
    action: RefineAction,
    selectedText?: string,
    extraInstruction?: string
  ) => {
    const sourceContent =
      action === 'rewrite_selection' && selectedText ? selectedText : draftContentHtml;
    if (!sourceContent.trim()) {
      await showErrorAlert(
        language === 'lo' ? 'ຍັງບໍ່ມີເນື້ອໃນ' : 'No Content Yet',
        language === 'lo'
          ? 'ກະລຸນາຮ່າງເອກະສານຫຼືພິມຂໍ້ຄວາມກ່ອນໃຊ້ AI Assistant.'
          : 'Generate or enter document content before running AI Assistant actions.'
      );
      return;
    }
    if (priorityVal === 'confidential' && !confidentialApprovedVal) {
      await showErrorAlert(
        language === 'lo' ? 'ຕ້ອງຢືນຢັນສິດເອກະສານລັບ' : 'Confidential Authorization Required',
        language === 'lo'
          ? 'ກະລຸນາໝາຍຕິກຢືນຢັນການອະນຸຍາດກ່ອນໃຊ້ Gemini AI ກັບເອກະສານລັບ.'
          : 'Confirm confidential authorization in the left context panel before calling Gemini AI.'
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAiWorking(true);

    const labels: Record<RefineAction, string> = {
      polish_formal: t.aiStudio.polishFormal,
      fix_spelling_lao: t.aiStudio.fixSpellingLao,
      shorten: t.aiStudio.shorten,
      expand: t.aiStudio.expand,
      rewrite_selection: language === 'lo' ? 'ຂຽນຂໍ້ຄວາມທີ່ເລືອກໃໝ່' : 'Rewrite Selection',
      translate_en: t.aiStudio.translateEn,
      translate_lo: t.aiStudio.translateLo,
      bilingual_parallel: t.aiStudio.bilingualParallel,
      summarize: t.aiStudio.summarize,
      compliance_check: t.aiStudio.complianceCheck,
    };

    try {
      const res = await requestAiRefine(
        {
          action,
          contentHtml: sourceContent,
          language: docLanguageVal,
          docType: selectedType,
          documentId: draftDocId || undefined,
          customInstruction: extraInstruction || customInstruction.trim() || undefined,
          confidentialAiApproved: confidentialApprovedVal,
        },
        { signal: controller.signal }
      );

      if (res.usage) {
        setLastUsage({
          modelUsed: res.modelUsed,
          ...res.usage,
        });
      }

      setProposal({
        action,
        actionLabel: labels[action],
        proposedHtml: res.contentHtml,
        summary: res.summary,
        complianceNotes: res.complianceNotes,
        missingFieldsWarnings: res.missingFieldsWarnings,
        targetSelection: action === 'rewrite_selection' ? selectedText : undefined,
        modelUsed: res.modelUsed,
      });
      setRightCollapsed(false);
      setMobileTab('assistant');
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') {
        await showSuccessToast(language === 'lo' ? 'ຍົກເລີກຄຳຂໍ AI ແລ້ວ' : 'AI request cancelled');
      } else {
        await showErrorAlert(
          language === 'lo' ? 'AI Assistant ຂັດຂ້ອງ' : 'AI Refinement Failed',
          error instanceof Error ? error.message : 'Unable to refine document.'
        );
      }
    } finally {
      abortRef.current = null;
      setAiWorking(false);
    }
  };

  const acceptProposal = async () => {
    if (!proposal) return;
    if (proposal.targetSelection) {
      const plainReplacement = proposal.proposedHtml
        .replace(/^<p>/i, '')
        .replace(/<\/p>$/i, '')
        .trim();
      if (draftContentHtml.includes(proposal.targetSelection)) {
        setDraftContentHtml(draftContentHtml.replace(proposal.targetSelection, plainReplacement));
      } else {
        setDraftContentHtml(`${draftContentHtml}\n${proposal.proposedHtml}`);
      }
    } else if (proposal.action !== 'summarize' && proposal.action !== 'compliance_check') {
      setDraftContentHtml(proposal.proposedHtml);
    }

    if (proposal.summary) setDraftSummary(proposal.summary);
    if (proposal.missingFieldsWarnings?.length) {
      setMissingWarnings(proposal.missingFieldsWarnings);
    }
    setProposal(null);
    setCustomInstruction('');
    await showSuccessToast(
      language === 'lo' ? 'ນຳໃຊ້ຂໍ້ສະເໜີ AI ແລ້ວ' : 'Applied AI proposal to canvas'
    );
  };

  const buildPreviewDocumentObject = (): OfficialDocument => {
    const deptCode =
      LHSE_DEPARTMENTS.find((d) => d.lo === departmentVal || d.en === departmentVal)?.id || 'GEN';
    return {
      id: draftDocId || 'preview_draft',
      docNumber:
        draftDocNumber ||
        `DRAFT-${deptCode}-${new Date().getFullYear()}-PREVIEW`,
      title: draftTitle || subjectVal || (language === 'lo' ? 'ສະບັບຮ່າງເອກະສານ' : 'Draft Document'),
      titleEn: draftTitleEn || subjectVal || 'Official Document Draft',
      docType: selectedType,
      language: docLanguageVal,
      department: departmentVal,
      departmentId: deptCode,
      recipient: recipientVal,
      references: referencesVal,
      contentHtml: draftContentHtml || '<p></p>',
      summary: draftSummary,
      status: 'draft',
      priority: priorityVal,
      confidentialAiApproved: confidentialApprovedVal,
      ownerId: profile?.uid || '',
      ownerName: profile?.displayName || 'LHSE Officer',
      reviewerId: '',
      reviewerName: '',
      approverId: '',
      approverName: '',
      signatureHash: '',
      integrityProofType: '',
      signedAt: '',
      registryCode: '',
      qrVerifyToken: '',
      version: draftVersion,
      tags: draftTags,
      aiAssisted: true,
      createdAt: new Date(),
    };
  };

  const persistDraftToFirestore = async (): Promise<string> => {
    if (!profile) throw new Error('Sign in required');
    const values = getValues();
    const resolvedTitle = draftTitle.trim() || values.subject.trim() || 'Untitled LHSE Draft';
    const deptCode =
      LHSE_DEPARTMENTS.find((d) => d.lo === values.department || d.en === values.department)?.id ||
      'GEN';

    if (!draftDocId) {
      const newId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const draftRef = `DRAFT-${deptCode}-${new Date().getFullYear()}-${String(
        Math.floor(1000 + Math.random() * 8999)
      )}`;
      await documentRepo.createDocument({
        id: newId,
        docNumber: draftRef,
        title: resolvedTitle,
        titleEn: draftTitleEn || resolvedTitle,
        docType: values.docType,
        language: values.language,
        department: values.department,
        departmentId: deptCode,
        recipient: values.recipient,
        references: values.references,
        contentHtml: draftContentHtml || '<p></p>',
        summary: draftSummary,
        status: 'draft',
        priority: values.priority,
        confidentialAiApproved: values.confidentialAiApproved,
        ownerId: profile.uid,
        ownerName: profile.displayName,
        reviewerId: '',
        reviewerName: '',
        approverId: '',
        approverName: '',
        signatureHash: '',
        integrityProofType: '',
        signedAt: '',
        registryCode: '',
        qrVerifyToken: '',
        version: 1,
        templateId: selectedTemplate?.id,
        templateVersion: selectedTemplate?.version,
        tags: draftTags,
        aiAssisted: true,
      });
      setDraftDocId(newId);
      setDraftDocNumber(draftRef);
      setDraftVersion(1);
      localStorage.removeItem(storageKey);
      await onCreated();
      return newId;
    }

    const nextVer = await documentRepo.updateDraftContent(
      draftDocId,
      {
        title: resolvedTitle,
        titleEn: draftTitleEn || resolvedTitle,
        docType: values.docType,
        language: values.language,
        department: values.department,
        departmentId: deptCode,
        recipient: values.recipient,
        references: values.references,
        contentHtml: draftContentHtml || '<p></p>',
        summary: draftSummary,
        priority: values.priority,
        confidentialAiApproved: values.confidentialAiApproved,
        tags: draftTags,
        aiAssisted: true,
      },
      {
        actorId: profile.uid,
        actorName: profile.displayName,
        currentStatus: 'draft',
        expectedVersion: draftVersion,
        action: 'AI_STUDIO_SAVE',
        comment: 'Updated draft from AI Drafting Studio V3',
      }
    );
    setDraftVersion(nextVer);
    localStorage.removeItem(storageKey);
    await onCreated();
    return draftDocId;
  };

  const handleSaveDraft = async () => {
    if (!draftContentHtml.trim()) {
      await showErrorAlert(
        language === 'lo' ? 'ຍັງບໍ່ມີເນື້ອໃນ' : 'Empty Draft',
        language === 'lo' ? 'ກະລຸນາຮ່າງຫຼືພິມເນື້ອໃນກ່ອນບັນທຶກ.' : 'Generate or write draft content before saving.'
      );
      return;
    }
    setSaving(true);
    try {
      await persistDraftToFirestore();
      await showSuccessToast(language === 'lo' ? 'ບັນທຶກສະບັບຮ່າງສຳເລັດ' : 'Draft saved to Firestore');
    } catch (error) {
      await showErrorAlert(
        language === 'lo' ? 'ບັນທຶກບໍ່ສຳເລັດ' : 'Save Failed',
        error instanceof Error ? error.message : 'Unable to save draft.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForReview = async () => {
    if (!profile || !draftContentHtml.trim()) return;
    const confirmed = await showConfirmDialog({
      title: language === 'lo' ? 'ຢືນຢັນການສົ່ງກວດສອບ?' : 'Submit Draft for Review?',
      text:
        language === 'lo'
          ? 'ລະບົບຈະບັນທຶກສະບັບຮ່າງ ແລະ ປ່ຽນສະຖານະເປັນ "ຍື່ນສະເໜີແລ້ວ" ຜ່ານ Server Workflow Engine.'
          : 'This will save your draft and submit it through the server-authoritative workflow engine.',
      confirmText: t.actions.submitReview,
      cancelText: t.actions.cancel,
    });
    if (!confirmed) return;

    setSubmitting(true);
    try {
      const savedId = await persistDraftToFirestore();
      await documentRepo.transitionStatus(
        savedId,
        { status: 'submitted' },
        {
          id: `audit_${Date.now()}`,
          documentId: savedId,
          action: 'SUBMIT_FOR_REVIEW',
          actorId: profile.uid,
          actorName: profile.displayName,
          fromStatus: 'draft',
          toStatus: 'submitted',
          comment: 'Submitted directly from Gemini AI Studio V3',
        },
        { expectedVersion: draftVersion }
      );
      await onCreated();
      await showSuccessToast(language === 'lo' ? 'ສົ່ງເຂົ້າຂັ້ນຕອນກວດສອບແລ້ວ' : 'Submitted for review');
      navigate(`/documents/${savedId}`, {
        state: { missingFieldsWarnings: missingWarnings },
      });
    } catch (error) {
      await showErrorAlert(
        language === 'lo' ? 'ສົ່ງກວດສອບບໍ່ສຳເລັດ' : 'Submission Failed',
        error instanceof Error ? error.message : 'Unable to submit document.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintPdf = () => {
    setCenterMode('preview');
    window.setTimeout(() => {
      window.print();
    }, 120);
  };

  const assistantQuickActions: { action: RefineAction; label: string }[] = [
    { action: 'polish_formal', label: t.aiStudio.polishFormal },
    { action: 'fix_spelling_lao', label: t.aiStudio.fixSpellingLao },
    { action: 'shorten', label: t.aiStudio.shorten },
    { action: 'expand', label: t.aiStudio.expand },
    { action: 'translate_en', label: t.aiStudio.translateEn },
    { action: 'translate_lo', label: t.aiStudio.translateLo },
    { action: 'bilingual_parallel', label: t.aiStudio.bilingualParallel },
    { action: 'summarize', label: t.aiStudio.summarize },
    { action: 'compliance_check', label: t.aiStudio.complianceCheck },
  ];

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-light)] dark:bg-emerald-950/60 text-[var(--accent-primary)] dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white leading-tight">
              {language === 'lo' ? 'Gemini AI Drafting Studio V3.0' : 'Gemini AI Drafting Studio V3.0'}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {t.aiStudio.subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {autosaveStatus && (
            <span className="text-xs text-gray-500 dark:text-gray-400 px-2 font-tabular">
              {autosaveStatus}
            </span>
          )}
          {lastUsage && (
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-tabular bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
              {lastUsage.modelUsed} · {lastUsage.totalTokens} tokens
            </span>
          )}
          <button
            type="button"
            onClick={() => setLeftCollapsed((v) => !v)}
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200"
          >
            {leftCollapsed ? <PanelLeftOpen className="w-3.5 h-3.5" /> : <PanelLeftClose className="w-3.5 h-3.5" />}
            <span>{language === 'lo' ? 'ຂໍ້ມູນຕັ້ງຕົ້ນ' : 'Context'}</span>
          </button>
          <button
            type="button"
            onClick={() => setRightCollapsed((v) => !v)}
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200"
          >
            {rightCollapsed ? <PanelRightOpen className="w-3.5 h-3.5" /> : <PanelRightClose className="w-3.5 h-3.5" />}
            <span>{language === 'lo' ? 'AI Assistant' : 'AI Assistant'}</span>
          </button>
        </div>
      </div>

      {/* Mobile Tab Switcher */}
      <div className="grid grid-cols-3 gap-2 lg:hidden">
        {([
          { id: 'input', label: language === 'lo' ? '1. ຂໍ້ມູນ' : '1. Input' },
          { id: 'editor', label: language === 'lo' ? '2. ຮ່າງ A4' : '2. Canvas' },
          { id: 'assistant', label: language === 'lo' ? '3. AI ຊ່ວຍ' : '3. Assistant' },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMobileTab(tab.id)}
            className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
              mobileTab === tab.id
                ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                : 'bg-white dark:bg-[#1F2937] text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3-Panel Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT PANEL: Input & Context */}
        {!leftCollapsed && (
          <form
            onSubmit={handleSubmit(onSubmitGenerate)}
            className={`${
              mobileTab === 'input' ? 'block' : 'hidden lg:block'
            } lg:col-span-4 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4 space-y-4`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-gray-800">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[var(--accent-primary)]" />
                <span>{language === 'lo' ? 'ຂໍ້ມູນ ແລະ ບໍລິບົດ' : 'Input & Context'}</span>
              </h3>
              <span className="text-[11px] font-tabular text-gray-400">21 Types</span>
            </div>

            {/* Quick Presets */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                {language === 'lo' ? 'ຕົວຢ່າງດ່ວນ:' : 'Quick presets:'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {quickPresets.map((preset) => (
                  <button
                    key={preset.labelEn}
                    type="button"
                    onClick={() => {
                      setValue('docType', preset.docType);
                      setValue('subject', preset.subject);
                      setValue('recipient', preset.recipient);
                      setValue('references', preset.references);
                      setValue('keyPoints', preset.keyPoints);
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-[var(--accent-primary)]"
                  >
                    {language === 'lo' ? preset.labelLo : preset.labelEn}
                  </button>
                ))}
              </div>
            </div>

            {/* Template Selector */}
            {templates.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
                  {language === 'lo' ? 'ເລືອກແບບຟອມອ້າງອີງ (ຖ້າມີ)' : 'Template Structure (Optional)'}
                </label>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => handleApplyTemplate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                >
                  <option value="">{language === 'lo' ? '-- ບໍ່ໃຊ້ແບບຟອມ --' : '-- Freeform AI Structure --'}</option>
                  {templates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {language === 'lo' ? tpl.nameLo : tpl.nameEn} (v{tpl.version || 1})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Document Type */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
                {language === 'lo' ? 'ປະເພດເອກະສານ' : 'Document Type'}
              </label>
              <select
                {...register('docType')}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              >
                {DOCUMENT_TYPES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {language === 'lo' ? item.nameLo : item.nameEn}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                {language === 'lo' ? selectedTypeDef.descriptionLo : selectedTypeDef.descriptionEn}
              </p>
            </div>

            {/* Language, Tone, Priority */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-200 mb-1">
                  {language === 'lo' ? 'ພາສາ' : 'Lang'}
                </label>
                <select
                  {...register('language')}
                  className="w-full px-2 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                >
                  <option value="lo">Lao</option>
                  <option value="en">English</option>
                  <option value="bilingual">LO + EN</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-200 mb-1">
                  {language === 'lo' ? 'ລະດັບ' : 'Tone'}
                </label>
                <select
                  {...register('tone')}
                  className="w-full px-2 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                >
                  <option value="formal">{language === 'lo' ? 'ທາງການ' : 'Formal'}</option>
                  <option value="executive">{language === 'lo' ? 'ບໍລິຫານ' : 'Executive'}</option>
                  <option value="urgent">{language === 'lo' ? 'ດ່ວນ' : 'Urgent'}</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-200 mb-1">
                  {language === 'lo' ? 'ຊັ້ນ' : 'Priority'}
                </label>
                <select
                  {...register('priority')}
                  className="w-full px-2 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                >
                  <option value="normal">{t.priorities.normal}</option>
                  <option value="urgent">{t.priorities.urgent}</option>
                  <option value="confidential">{t.priorities.confidential}</option>
                </select>
              </div>
            </div>

            {priorityVal === 'confidential' && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>
                    {language === 'lo' ? 'ຢືນຢັນເອກະສານລັບ' : 'Confidential Guard'}
                  </span>
                </div>
                <label className="flex items-start gap-2 cursor-pointer text-amber-900 dark:text-amber-200">
                  <input type="checkbox" {...register('confidentialAiApproved')} className="mt-0.5 rounded" />
                  <span className="text-[11px]">
                    {language === 'lo'
                      ? 'ຂ້າພະເຈົ້າໄດ້ຮັບອະນຸຍາດຈາກອົງກອນໃຫ້ໃຊ້ Gemini AI ກັບເອກະສານລັບນີ້.'
                      : 'I confirm organizational authorization for Gemini AI on this confidential document.'}
                  </span>
                </label>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
                {t.aiStudio.departmentLabel}
              </label>
              <select
                {...register('department')}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              >
                {LHSE_DEPARTMENTS.map((dept) => (
                  <option key={dept.id} value={language === 'lo' ? dept.lo : dept.en}>
                    {language === 'lo' ? dept.lo : dept.en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
                {t.aiStudio.recipientLabel}
              </label>
              <input
                type="text"
                {...register('recipient')}
                placeholder={language === 'lo' ? 'ທ່ານ ຜູ້ອຳນວຍການໃຫຍ່ LHSE' : 'Managing Director, LHSE'}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
                {t.aiStudio.subjectLabel}
              </label>
              <input
                type="text"
                {...register('subject')}
                placeholder={language === 'lo' ? 'ລະບຸເລື່ອງຂອງເອກະສານ...' : 'Enter subject...'}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
              {errors.subject && <p className="text-[11px] text-red-600 mt-1">{errors.subject.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">
                {t.aiStudio.referencesLabel}
              </label>
              <input
                type="text"
                {...register('references')}
                placeholder={language === 'lo' ? 'ໜັງສືເລກທີ .../ລຖລ' : 'Letter No. / Legal Ref...'}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
                  {t.aiStudio.keyPointsLabel}
                </label>
                <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] cursor-pointer hover:underline">
                  <FileUp className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[140px]">
                    {referenceFileName || (language === 'lo' ? 'ແນບ .txt/.docx' : 'Attach .txt/.docx')}
                  </span>
                  <input
                    type="file"
                    accept=".txt,.md,.csv,.docx"
                    className="hidden"
                    onChange={handleReferenceFile}
                  />
                </label>
              </div>
              <textarea
                rows={4}
                {...register('keyPoints')}
                placeholder={
                  language === 'lo'
                    ? 'ປ້ອນເປົ້າໝາຍ, ຕົວເລກ, ກຳນົດເວລາ (AI ຈະບໍ່ປັ້ນແຕ່ງຂໍ້ມູນທີ່ບໍ່ມີ)...'
                    : 'Verified objectives, figures, dates, and requested actions...'
                }
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
              {errors.keyPoints && <p className="text-[11px] text-red-600 mt-1">{errors.keyPoints.message}</p>}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={generating}
                style={{ backgroundColor: 'var(--accent-primary)' }}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.aiStudio.generating}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{t.aiStudio.generateBtn}</span>
                  </>
                )}
              </button>
              {(generating || aiWorking) && (
                <button
                  type="button"
                  onClick={cancelOngoingAiRequest}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{language === 'lo' ? 'ຢຸດ' : 'Cancel'}</span>
                </button>
              )}
            </div>
          </form>
        )}

        {/* CENTER PANEL: Live Editable A4 Draft Canvas */}
        <div
          className={`${mobileTab === 'editor' ? 'block' : 'hidden lg:block'} ${
            leftCollapsed && rightCollapsed
              ? 'lg:col-span-12'
              : leftCollapsed || rightCollapsed
              ? 'lg:col-span-8'
              : 'lg:col-span-5'
          } space-y-3`}
        >
          {/* Canvas Toolbar & Actions */}
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCenterMode('edit')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    centerMode === 'edit'
                      ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                      : 'bg-[#F4F7F5] dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700'
                  }`}
                >
                  {t.actions.editMode}
                </button>
                <button
                  type="button"
                  onClick={() => setCenterMode('preview')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    centerMode === 'preview'
                      ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                      : 'bg-[#F4F7F5] dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{t.actions.previewA4}</span>
                </button>
                {centerMode === 'preview' && (
                  <select
                    aria-label="A4 zoom"
                    value={previewZoom}
                    onChange={(e) => setPreviewZoom(Number(e.target.value) as 75 | 90 | 100 | 115)}
                    className="px-2 py-1.5 rounded-lg text-xs font-tabular bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                  >
                    <option value={75}>75%</option>
                    <option value={90}>90%</option>
                    <option value={100}>100%</option>
                    <option value={115}>115%</option>
                  </select>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveDraft}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-[var(--accent-primary)]"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? '...' : t.actions.saveDraft}</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportDocumentToDocx(buildPreviewDocumentObject())}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-[var(--accent-primary)]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>DOCX</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  title={
                    language === 'lo'
                      ? 'ເປີດໜ້າຕ່າງພິມຂອງ Browser ເພື່ອບັນທຶກເປັນ PDF'
                      : 'Opens browser Print dialog to Save as PDF'
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-[var(--accent-primary)]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  disabled={submitting || !draftContentHtml.trim()}
                  onClick={handleSubmitForReview}
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t.actions.submitReview}</span>
                </button>
              </div>
            </div>

            {/* Editable Title & Status Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder={language === 'lo' ? 'ຫົວຂໍ້ເອກະສານ (ພາສາລາວ)...' : 'Document Title...'}
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={draftTitleEn}
                  onChange={(e) => setDraftTitleEn(e.target.value)}
                  placeholder="English title (optional)"
                  className="flex-1 px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                />
                {draftDocId && (
                  <button
                    type="button"
                    onClick={() => navigate(`/documents/${draftDocId}`)}
                    title={language === 'lo' ? 'ເປີດໃນໜ້າແກ້ໄຂເຕັມ' : 'Open Full Editor'}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium bg-emerald-50 text-[var(--accent-primary)] border border-emerald-200 shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="font-tabular">v{draftVersion}</span>
                  </button>
                )}
              </div>
            </div>

            {missingWarnings.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {language === 'lo'
                      ? 'ຂໍ້ມູນທີ່ຄວນເພີ່ມເຕີມໃຫ້ຄົບຖ້ວນ (AI ບໍ່ໄດ້ປັ້ນແຕ່ງຂຶ້ນເອງ):'
                      : 'Missing Details Flagged by AI (Fill Manually):'}
                  </span>
                </div>
                <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                  {missingWarnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Canvas Content: Editor vs Scaled A4 Preview */}
          {centerMode === 'edit' ? (
            <RichTextEditor
              value={draftContentHtml}
              onChange={setDraftContentHtml}
              editable
              aiLoading={aiWorking}
              autosaveLabel={autosaveStatus}
              onAiRefine={(action, selected) => runAssistantRefine(action, selected)}
            />
          ) : (
            <div className="bg-gray-100 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 overflow-auto max-h-[820px]">
              <div
                style={{
                  transform: `scale(${previewZoom / 100})`,
                  transformOrigin: 'top center',
                }}
              >
                <A4DocumentPreview document={buildPreviewDocumentObject()} />
              </div>
            </div>
          )}
        </div>

        {/* RIGHT PANEL: Gemini AI Assistant */}
        {!rightCollapsed && (
          <div
            className={`${
              mobileTab === 'assistant' ? 'block' : 'hidden lg:block'
            } lg:col-span-3 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4 space-y-4`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-gray-800">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                <Wand2 className="w-4 h-4 text-[var(--accent-primary)]" />
                <span>{language === 'lo' ? 'Gemini AI Assistant' : 'Gemini AI Assistant'}</span>
              </h3>
              {aiWorking && (
                <button
                  type="button"
                  onClick={cancelOngoingAiRequest}
                  className="text-[11px] font-semibold text-red-600 hover:underline"
                >
                  {language === 'lo' ? 'ຢຸດ' : 'Cancel'}
                </button>
              )}
            </div>

            {/* Quick Refinement Buttons */}
            <div className="grid grid-cols-1 gap-1.5">
              {assistantQuickActions.map((item) => (
                <button
                  key={item.action}
                  type="button"
                  disabled={aiWorking || !draftContentHtml.trim()}
                  onClick={() => runAssistantRefine(item.action)}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition-colors disabled:opacity-45"
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Custom AI Instruction Prompt */}
            <div className="pt-2 border-t border-gray-100 dark:border-gray-800 space-y-2">
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
                {language === 'lo' ? 'ຄຳສັ່ງແກ້ໄຂເພີ່ມເຕີມ' : 'Custom AI Instruction'}
              </label>
              <textarea
                rows={3}
                value={customInstruction}
                onChange={(e) => setCustomInstruction(e.target.value)}
                placeholder={
                  language === 'lo'
                    ? 'ເຊັ່ນ: ເພີ່ມຕາຕະລາງງົບປະມານ ຫຼື ປັບສຳນວນສຳລັບຄະນະບໍລິຫານ...'
                    : 'e.g., Add a milestone table or make the closing paragraph more formal...'
                }
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
              <button
                type="button"
                disabled={aiWorking || !customInstruction.trim() || !draftContentHtml.trim()}
                onClick={() => runAssistantRefine('polish_formal', undefined, customInstruction)}
                style={{ backgroundColor: 'var(--accent-primary)' }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
              >
                {aiWorking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{language === 'lo' ? 'ສັ່ງ AI ປັບປຸງ' : 'Run Custom Refinement'}</span>
              </button>
            </div>

            {/* Accept / Reject Proposal Diff Preview */}
            {proposal && (
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--accent-primary)] dark:text-emerald-300">
                    {proposal.actionLabel}
                  </span>
                  <span className="text-[10px] text-gray-500 font-tabular">{proposal.modelUsed}</span>
                </div>

                {proposal.targetSelection && (
                  <p className="text-[11px] text-gray-600 dark:text-gray-300 bg-white/80 dark:bg-gray-900/60 p-2 rounded-lg border border-gray-200 dark:border-gray-700">
                    <span className="font-semibold">
                      {language === 'lo' ? 'ຂໍ້ຄວາມເດີມ: ' : 'Target: '}
                    </span>
                    {proposal.targetSelection}
                  </p>
                )}

                {proposal.summary && (
                  <p className="text-xs text-gray-800 dark:text-gray-200 leading-relaxed">
                    {proposal.summary}
                  </p>
                )}

                {proposal.complianceNotes && proposal.complianceNotes.length > 0 && (
                  <ul className="list-disc pl-4 text-[11px] text-gray-700 dark:text-gray-300 space-y-0.5">
                    {proposal.complianceNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                )}

                {proposal.action !== 'summarize' && proposal.action !== 'compliance_check' && (
                  <div
                    className="max-h-48 overflow-y-auto p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs text-gray-800 dark:text-gray-200 prose prose-xs max-w-none"
                    dangerouslySetInnerHTML={{
                      __html: DOMPurify.sanitize(proposal.proposedHtml),
                    }}
                  />
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={acceptProposal}
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold text-white"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{language === 'lo' ? 'ນຳໃຊ້' : 'Accept'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProposal(null)}
                    className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{language === 'lo' ? 'ປະຕິເສດ' : 'Reject'}</span>
                  </button>
                </div>
              </div>
            )}

            {draftSummary && !proposal && (
              <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 space-y-1">
                <p className="text-[11px] font-semibold text-gray-700 dark:text-gray-200">
                  {language === 'lo' ? 'ສະຫຼຸບສັງລວມ:' : 'Document Summary:'}
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">{draftSummary}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
