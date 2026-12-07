import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { documentRepo } from '../repositories/DocumentRepository';
import { requestAiDraft } from '../services/aiClient';
import { LHSE_DEPARTMENTS } from '../types/document';
import { showErrorAlert, showSuccessToast } from '../utils/swal';

const aiDraftFormSchema = z.object({
  docType: z.enum(['official_letter', 'proposal', 'memo', 'decision', 'report', 'contract']),
  language: z.enum(['lo', 'en', 'bilingual']),
  department: z.string().min(1),
  recipient: z.string().max(250),
  subject: z.string().min(3, 'Please enter a document subject').max(300),
  keyPoints: z.string().min(10, 'Provide at least 10 characters of key points').max(8000),
  tone: z.enum(['formal', 'executive', 'urgent']),
});

type AiDraftFormValues = z.infer<typeof aiDraftFormSchema>;

export function AiStudioPage({ onCreated }: { onCreated: () => Promise<void> }) {
  const { profile } = useAuth();
  const { language, t } = useTheme();
  const navigate = useNavigate();
  const [generating, setGenerating] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<AiDraftFormValues>({
    resolver: zodResolver(aiDraftFormSchema),
    defaultValues: {
      docType: 'official_letter',
      language: 'lo',
      department: profile?.department || LHSE_DEPARTMENTS[0].lo,
      recipient: '',
      subject: '',
      keyPoints: '',
      tone: 'formal',
    },
  });

  const quickPresets = [
    {
      labelLo: 'ໜັງສືສະເໜີແຜນການລົງທຶນ',
      labelEn: 'Energy Investment Proposal',
      docType: 'proposal' as const,
      subject: 'ຂໍອະນຸມັດແຜນການສຶກສາຄວາມເປັນໄປໄດ້ໂຄງການພະລັງງານສະອາດ 2026',
      recipient: 'ທ່ານ ຜູ້ອຳນວຍການໃຫຍ່ LHSE',
      keyPoints:
        'ອີງຕາມແຜນຍຸດທະສາດພະລັງງານແຫ່ງຊາດ. ສະເໜີງົບປະມານສຶກສາຄວາມເປັນໄປໄດ້ດ້ານເຕັກນິກ ແລະ ການເງິນ ສຳລັບໂຄງການພະລັງງານແສງຕາເວັນ ແລະ ພະລັງງານນ້ຳຂະໜາດກາງ.',
    },
    {
      labelLo: 'ບົດບັນທຶກກອງປະຊຸມ',
      labelEn: 'Board Meeting Memo',
      docType: 'memo' as const,
      subject: 'ບົດບັນທຶກກອງປະຊຸມທົບທວນຜົນການດຳເນີນງານໄຕມາດທີ IV ປີ 2026',
      recipient: 'ຄະນະບໍລິຫານ ແລະ ຫົວໜ້າພະແນກ LHSE',
      keyPoints:
        'ສະຫຼຸບລາຍຮັບເງິນປັນຜົນຈາກໂຄງການໄຟຟ້າພະລັງງານນ້ຳ, ການຕິດຕາມຄວາມຄືບໜ້າການຫັນເປັນດິຈິຕອນ ແລະ ແຜນວຽກຈຸດສຸມໃນໄຕມາດຕໍ່ໄປ.',
    },
  ];

  const onSubmit = async (values: AiDraftFormValues) => {
    if (!profile) return;
    setGenerating(true);
    try {
      const draft = await requestAiDraft({
        docType: values.docType,
        language: values.language,
        department: values.department,
        recipient: values.recipient,
        subject: values.subject,
        keyPoints: values.keyPoints,
        tone: values.tone,
      });

      const docId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const seqNum = String(Math.floor(100 + Math.random() * 899));

      await documentRepo.createDocument({
        id: docId,
        docNumber: `${seqNum}/ລຖລ`,
        title: draft.title,
        titleEn: draft.titleEn,
        docType: values.docType,
        language: values.language,
        department: values.department,
        recipient: values.recipient,
        contentHtml: draft.contentHtml,
        summary: draft.summary,
        status: 'draft',
        priority: values.tone === 'urgent' ? 'urgent' : 'normal',
        ownerId: profile.uid,
        ownerName: profile.displayName,
        reviewerId: '',
        reviewerName: '',
        approverId: '',
        approverName: '',
        signatureHash: '',
        signedAt: '',
        registryCode: '',
        qrVerifyToken: '',
        tags: draft.suggestedTags,
        aiAssisted: true,
      });

      await onCreated();
      await showSuccessToast(
        language === 'lo' ? 'AI ຮ່າງເອກະສານສຳເລັດແລ້ວ' : 'Gemini AI draft created'
      );
      navigate(`/documents/${docId}`);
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

        {/* Quick Prompt Presets */}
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
              {language === 'lo' ? 'ປະເພດເອກະສານ' : 'Document Type'}
            </label>
            <select
              {...register('docType')}
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            >
              {Object.entries(t.docTypes).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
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
              {t.aiStudio.toneLabel}
            </label>
            <select
              {...register('tone')}
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            >
              <option value="formal">{language === 'lo' ? 'ທາງການມາດຕະຖານ' : 'Formal Official'}</option>
              <option value="executive">{language === 'lo' ? 'ລະດັບຜູ້ບໍລິຫານ' : 'Executive Directive'}</option>
              <option value="urgent">{language === 'lo' ? 'ດ່ວນ / ຮີບດ່ວນ' : 'Urgent Notice'}</option>
            </select>
          </div>
        </div>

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
            {t.aiStudio.keyPointsLabel}
          </label>
          <textarea
            rows={5}
            {...register('keyPoints')}
            placeholder={
              language === 'lo'
                ? 'ປ້ອນເອກະສານອ້າງອີງ, ເປົ້າໝາຍ, ຕົວເລກງົບປະມານ, ກຳນົດເວລາ ແລະ ຂໍ້ສະເໜີ...'
                : 'Provide legal references, key objectives, figures, deadlines, and requested actions...'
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
