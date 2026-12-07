import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { formatDateVientiane } from '../i18n/translations';
import type { OfficialDocument } from '../types/document';

export function ApprovalsPage({ documents }: { documents: OfficialDocument[] }) {
  const { language, t } = useTheme();
  const navigate = useNavigate();

  const queue = useMemo(
    () =>
      documents.filter(
        (d) =>
          d.status === 'pending_review' ||
          d.status === 'pending_approval' ||
          d.status === 'approved'
      ),
    [documents]
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.nav.approvals}</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          {language === 'lo'
            ? 'ເອກະສານທີ່ລໍຖ້າການກວດສອບ, ອະນຸມັດ ແລະ ລົງລາຍເຊັນດິຈິຕອນ'
            : 'Documents awaiting review, executive digital signature, or official registration'}
        </p>
      </div>

      {queue.length === 0 ? (
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-10 text-center">
          <CheckCircle2 className="w-8 h-8 text-[var(--accent-primary)] mx-auto mb-2" />
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
            {language === 'lo' ? 'ບໍ່ມີເອກະສານຄ້າງອະນຸມັດ' : 'All caught up — no pending approvals'}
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
                <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                  <Clock className="w-3.5 h-3.5" />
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
