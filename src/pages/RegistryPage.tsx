import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Hash, QrCode, Search, ShieldCheck } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { formatDateVientiane } from '../i18n/translations';
import type { OfficialDocument } from '../types/document';

export function RegistryPage({ documents }: { documents: OfficialDocument[] }) {
  const { language, t } = useTheme();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [lookup, setLookup] = useState(searchParams.get('verify') || '');

  const registeredDocs = useMemo(
    () =>
      documents.filter(
        (d) => d.status === 'registered' || d.status === 'archived' || d.status === 'approved'
      ),
    [documents]
  );

  const filtered = useMemo(() => {
    const q = lookup.trim().toLowerCase();
    if (!q) return registeredDocs;
    return registeredDocs.filter(
      (d) =>
        d.registryCode.toLowerCase().includes(q) ||
        d.qrVerifyToken.toLowerCase().includes(q) ||
        d.docNumber.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q)
    );
  }, [registeredDocs, lookup]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.nav.registry}</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          {language === 'lo'
            ? 'ທະບຽນເລກທີເອກະສານທາງການ ແລະ ການກວດສອບລະຫັດ QR ຢັ້ງຢືນຄວາມຖືກຕ້ອງ'
            : 'Official LHSE document registry & cryptographic QR verification lookup'}
        </p>
      </div>

      {/* QR / Registry Lookup Bar */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4 flex items-center gap-3">
        <QrCode className="w-5 h-5 text-[var(--accent-primary)] shrink-0" />
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={lookup}
            onChange={(e) => setLookup(e.target.value)}
            placeholder={
              language === 'lo'
                ? 'ປ້ອນເລກທະບຽນ (LHSE-2026-...) ຫຼື ລະຫັດ QR Token ເພື່ອກວດສອບ...'
                : 'Enter registry code (LHSE-2026-...) or QR verification token...'
            }
            className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-10 text-center">
          <Hash className="w-8 h-8 text-gray-400 mx-auto mb-2" />
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {language === 'lo'
              ? 'ຍັງບໍ່ມີເອກະສານທີ່ລົງທະບຽນເລກທີທາງການ'
              : 'No registered official records match your query.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((docItem) => (
            <button
              key={docItem.id}
              type="button"
              onClick={() => navigate(`/documents/${docItem.id}`)}
              className="w-full text-left bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4 md:p-5 hover:border-[var(--accent-primary)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span className="font-tabular">{docItem.registryCode || docItem.docNumber}</span>
                  <span>·</span>
                  <span>{t.statuses[docItem.status]}</span>
                </div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white mt-1 truncate">
                  {docItem.title}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {docItem.approverName || docItem.ownerName} · {docItem.department} · {formatDateVientiane(docItem.updatedAt)}
                </p>
              </div>
              <div className="sm:text-right shrink-0">
                <p className="font-tabular text-xs font-medium text-gray-500 dark:text-gray-400">
                  {docItem.qrVerifyToken || 'Verified'}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
