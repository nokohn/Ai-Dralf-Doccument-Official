import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import JSZip from 'jszip';
import { z } from 'zod';
import { FileUp, Loader2, ShieldAlert, Sparkles } from 'lucide-react';
import { DOCUMENT_TYPES, DOCUMENT_TYPE_IDS } from '../config/documentTypes';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { documentRepo } from '../repositories/DocumentRepository';
import { requestAiDraft } from '../services/aiClient';
import { LHSE_DEPARTMENTS } from '../types/document';
import { showErrorAlert, showSuccessToast } from '../utils/swal';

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
  const [generating, setGenerating] = useState(false);
  const [referenceFileName, setReferenceFileName] = useState('');
  const [referenceDocText, setReferenceDocText] = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<AiDraftFormValues>({
    resolver: zodResolver(aiDraftFormSchema),
    defaultValues: {
      docType: 'official_letter',
      language: 'lo',
      department: profile?.department || LHSE_DEPARTMENTS[0].lo,
      recipient: '',
      references: '',
      subject: '',
      keyPoints: '',
      priority: 'normal',
      confidentialAiApproved: false,
      tone: 'formal',
    },
  });

  const priorityVal = watch('priority');
  const selectedType = watch('docType');
  const selectedTypeDef = DOCUMENT_TYPES.find((d) => d.id === selectedType) || DOCUMENT_TYPES[0];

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
        'ແຕ່ງຕັ້ງຄະນະຮັບຜິດຊອບຄຸ້ມຄອງລະບົບເອກະສານອັດສະລິຍະ LHSE Smart Document AI V2.0 ແລະ ກຳນົດພາລະບົດບາດແຕ່ລະພາກສ່ວນ.',
    },
  ];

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

  const onSubmit = async (values: AiDraftFormValues) => {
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

    setGenerating(true);
    try {
      const draft = await requestAiDraft({
        docType: values.docType,
        language: values.language,
        department: values.department,
        recipient: values.recipient,
        subject: values.subject,
        keyPoints: values.keyPoints,
        references: values.references,
        referenceDocumentText: referenceDocText || undefined,
        priority: values.priority,
        confidentialAiApproved: values.confidentialAiApproved,
        tone: values.tone,
      });

      const docId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const year = new Date().getFullYear();
      const deptCode = LHSE_DEPARTMENTS.find((d) => d.lo === values.department || d.en === values.department)?.id || 'GEN';
      const draftRef = `DRAFT-${deptCode}-${year}-${String(Math.floor(1000 + Math.random() * 8999))}`;

      await documentRepo.createDocument({
        id: docId,
        docNumber: draftRef,
        title: draft.title,
        titleEn: draft.titleEn,
        docType: values.docType,
        language: values.language,
        department: values.department,
        departmentId: deptCode,
        recipient: values.recipient,
        references: values.references,
        contentHtml: draft.contentHtml,
        summary: draft.summary,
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
        tags: draft.suggestedTags,
        aiAssisted: true,
      });

      await onCreated();
      await showSuccessToast(
        language === 'lo' ? 'AI ຮ່າງເອກະສານສຳເລັດແລ້ວ' : 'Gemini AI draft created'
      );
      navigate(`/documents/${docId}`, {
        state: { missingFieldsWarnings: draft.missingFieldsWarnings },
      });
    } catch (error) {
      await showErrorAlert(
        language === 'lo' ? 'ການຮ່າງດ້ວຍ AI ຂັດຂ້ອງ' : 'AI Generation Failed',
        error instanceof Error ? error.message : 'Unable to generate AI draft.'
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 md:p-6">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[var(--accent-light)] dark:bg-emerald-950/60 text-[var(--accent-primary)] dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">
              {t.aiStudio.title}
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
              {t.aiStudio.subtitle}
            </p>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {language === 'lo' ? 'ຕົວຢ່າງດ່ວນ:' : 'Quick presets:'}
          </span>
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
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-[var(--accent-primary)] transition-colors"
            >
              {language === 'lo' ? preset.labelLo : preset.labelEn}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 md:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
              {language === 'lo' ? 'ປະເພດເອກະສານ (21 ປະເພດ)' : 'Document Type (21 Types)'}
            </label>
            <select
              {...register('docType')}
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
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

          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
              {t.aiStudio.langLabel}
            </label>
            <select
              {...register('language')}
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            >
              <option value="lo">ພາສາລາວ (Lao Official)</option>
              <option value="en">English (Formal Institutional)</option>
              <option value="bilingual">ສອງພາສາ (Lao + English)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
              {t.aiStudio.toneLabel} & {language === 'lo' ? 'ຄວາມສຳຄັນ' : 'Priority'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <select
                {...register('tone')}
                className="w-full px-2.5 py-2.5 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              >
                <option value="formal">{language === 'lo' ? 'ທາງການ' : 'Formal'}</option>
                <option value="executive">{language === 'lo' ? 'ຜູ້ບໍລິຫານ' : 'Executive'}</option>
                <option value="urgent">{language === 'lo' ? 'ດ່ວນ' : 'Urgent'}</option>
              </select>
              <select
                {...register('priority')}
                className="w-full px-2.5 py-2.5 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              >
                <option value="normal">{t.priorities.normal}</option>
                <option value="urgent">{t.priorities.urgent}</option>
                <option value="confidential">{t.priorities.confidential}</option>
              </select>
            </div>
          </div>
        </div>

        {priorityVal === 'confidential' && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs space-y-2">
            <div className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                {language === 'lo'
                  ? 'ເອກະສານຊັ້ນລັບ: ຕ້ອງການການຢືນຢັນກ່ອນໃຊ້ Gemini AI'
                  : 'Confidential Classification Guard'}
              </span>
            </div>
            <label className="flex items-start gap-2 cursor-pointer text-amber-900 dark:text-amber-200">
              <input type="checkbox" {...register('confidentialAiApproved')} className="mt-0.5 rounded" />
              <span>
                {language === 'lo'
                  ? 'ຂ້າພະເຈົ້າຢືນຢັນວ່າໄດ້ຮັບອະນຸຍາດຈາກອົງກອນໃຫ້ປະມວນຜົນເນື້ອໃນລັບນີ້ຜ່ານ AI ຂອງລະບົບ.'
                  : 'I confirm organizational authorization to process this confidential draft through server-side Gemini AI.'}
              </span>
            </label>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
              {t.aiStudio.departmentLabel}
            </label>
            <select
              {...register('department')}
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            >
              {LHSE_DEPARTMENTS.map((dept) => (
                <option key={dept.id} value={language === 'lo' ? dept.lo : dept.en}>
                  {language === 'lo' ? dept.lo : dept.en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
              {t.aiStudio.recipientLabel}
            </label>
            <input
              type="text"
              {...register('recipient')}
              placeholder={language === 'lo' ? 'ເຊັ່ນ: ທ່ານ ຜູ້ອຳນວຍການໃຫຍ່ LHSE' : 'e.g., Managing Director, LHSE'}
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
              {t.aiStudio.subjectLabel}
            </label>
            <input
              type="text"
              {...register('subject')}
              placeholder={language === 'lo' ? 'ລະບຸເລື່ອງຂອງເອກະສານ...' : 'Enter official document subject...'}
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            />
            {errors.subject && (
              <p className="text-xs text-red-600 mt-1">{errors.subject.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
              {t.aiStudio.referencesLabel}
            </label>
            <input
              type="text"
              {...register('references')}
              placeholder={language === 'lo' ? 'ເຊັ່ນ: ໜັງສືເລກທີ .../ລຖລ, ກົດໝາຍວ່າດ້ວຍ...' : 'e.g., Letter No. ..., Enterprise Law...'}
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
              {t.aiStudio.keyPointsLabel}
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)] cursor-pointer hover:underline">
              <FileUp className="w-3.5 h-3.5" />
              <span>
                {referenceFileName
                  ? referenceFileName
                  : language === 'lo'
                  ? 'ແນບໄຟລ໌ອ້າງອີງ (.txt/.docx)'
                  : 'Import Reference (.txt/.docx)'}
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
            rows={5}
            {...register('keyPoints')}
            placeholder={
              language === 'lo'
                ? 'ປ້ອນເປົ້າໝາຍ, ຕົວເລກງົບປະມານ, ກຳນົດເວລາ ແລະ ຂໍ້ສະເໜີ (AI ຈະບໍ່ປັ້ນແຕ່ງຂໍ້ມູນທີ່ບໍ່ໄດ້ລະບຸ)...'
                : 'Provide objectives, verified figures, deadlines, and requested actions (AI will never fabricate missing dates or numbers)...'
            }
            className="w-full px-3 py-2.5 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          />
          {errors.keyPoints && (
            <p className="text-xs text-red-600 mt-1">{errors.keyPoints.message}</p>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={generating}
            style={{ backgroundColor: 'var(--accent-primary)' }}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl text-sm font-semibold text-white hover:opacity-95 transition-opacity disabled:opacity-60"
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
        </div>
      </form>
    </div>
  );
}
