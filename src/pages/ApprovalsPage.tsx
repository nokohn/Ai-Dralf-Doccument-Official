import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, FileCheck2 } from 'lucide-react';
import type { DocumentStatus } from '../config/workflowMatrix';
import { useTheme } from '../contexts/ThemeContext';
import { formatDateVientiane } from '../i18n/translations';
import type { OfficialDocument } from '../types/document';

const APPROVAL_QUEUE_STATUSES: readonly DocumentStatus[] = [
  'submitted',
  'pending_review',
  'pending_approval',
  'approved',
  'pending_signature',
  'signed',
];

export function ApprovalsPage({ documents }: { documents: OfficialDocument[] }) {
  const { language, t } = useTheme();
  const navigate = useNavigate();
  const [stageFilter, setStageFilter] = useState<'all' | DocumentStatus>('all');

  const queue = useMemo(() => {
    return documents.filter((d) => {
      if (!APPROVAL_QUEUE_STATUSES.includes(d.status)) return false;
      if (stageFilter !== 'all' && d.status !== stageFilter) return false;
      return true;
    });
  }, [documents, stageFilter]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.nav.approvals}</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          {language === 'lo'
            ? 'ເອກະສານທີ່ລໍຖ້າການກວດສອບ, ອະນຸມັດ, ລົງລາຍເຊັນ HMAC ແລະ ລົງທະບຽນ'
            : 'Documents awaiting review, executive approval, HMAC integrity signing, or registration'}
        </p>
      </div>

      {/* Stage Filter Tabs */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-2 flex items-center gap-1.5 overflow-x-auto">
        <button
          type="button"
          onClick={() => setStageFilter('all')}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
            stageFilter === 'all'
              ? 'bg-[var(--accent-primary)] text-white'
              : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
          }`}
        >
          {t.actions.all}
        </button>
        {APPROVAL_QUEUE_STATUSES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStageFilter(st)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
              stageFilter === st
                ? 'bg-[var(--accent-primary)] text-white'
                : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            {t.statuses[st]}
          </button>
        ))}
      </div>

      {queue.length === 0 ? (
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-10 text-center">
          <CheckCircle2 className="w-8 h-8 text-[var(--accent-primary)] mx-auto mb-2" />
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
            {language === 'lo' ? 'ບໍ່ມີເອກະສານຄ້າງໃນຂັ້ນຕອນນີ້' : 'All caught up — no pending items in this stage'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {queue.map((docItem) => (
            <button
              key={docItem.id}
              type="button"
              onClick={() => navigate(`/documents/${docItem.id}`)}
              className="text-left bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 hover:border-[var(--accent-primary)] transition-colors space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-tabular font-semibold text-gray-500 dark:text-gray-400">
                  {docItem.docNumber}
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    docItem.status === 'signed' || docItem.status === 'approved'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {docItem.status === 'signed' ? (
                    <FileCheck2 className="w-3.5 h-3.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5" />
                  )}
                  {t.statuses[docItem.status]}
                </span>
              </div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white line-clamp-2">
                {docItem.title}
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {docItem.ownerName} · {docItem.department} · {formatDateVientiane(docItem.updatedAt)}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
