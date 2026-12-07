import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ExternalLink, Hash, QrCode, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { VERIFIABLE_STATUSES } from '../config/workflowMatrix';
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
        (d) => VERIFIABLE_STATUSES.includes(d.status) || d.status === 'approved'
      ),
    [documents]
  );

  const filtered = useMemo(() => {
    const q = lookup.trim().toLowerCase();
    if (!q) return registeredDocs;
    return registeredDocs.filter(
      (d) =>
        (d.registryCode || '').toLowerCase().includes(q) ||
        (d.qrVerifyToken || '').toLowerCase().includes(q) ||
        (d.docNumber || '').toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q)
    );
  }, [registeredDocs, lookup]);

  const handleOpenPublicVerify = () => {
    const cleaned = lookup.trim();
    if (cleaned.startsWith('LHSE_')) {
      navigate(`/verify/${encodeURIComponent(cleaned)}`);
    } else {
      navigate('/verify');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.nav.registry}</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            {language === 'lo'
              ? 'ທະບຽນເລກທີເອກະສານທາງການ ແລະ ການກວດສອບລະຫັດ QR ຢັ້ງຢືນຄວາມຖືກຕ້ອງ'
              : 'Official LHSE sequential registry & cryptographic QR verification lookup'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenPublicVerify}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1F2937] hover:border-[var(--accent-primary)] whitespace-nowrap self-start"
        >
          <QrCode className="w-4 h-4 text-[var(--accent-primary)]" />
          <span>{language === 'lo' ? 'ໜ້າກວດສອບສາທາລະນະ' : 'Public Verify Portal'}</span>
        </button>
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
                ? 'ປ້ອນເລກທະບຽນ (LHSE-EXEC-2026-...) ຫຼື ລະຫັດ QR Token...'
                : 'Enter registry code (LHSE-EXEC-2026-...) or QR token (LHSE_...)...'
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
              : 'No signed or registered official records match your query.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((docItem) => (
            <div
              key={docItem.id}
              className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4 md:p-5 hover:border-[var(--accent-primary)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <button
                type="button"
                onClick={() => navigate(`/documents/${docItem.id}`)}
                className="min-w-0 flex-1 text-left"
              >
                <div
                  className={`flex items-center gap-2 text-xs font-semibold ${
                    docItem.status === 'revoked'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {docItem.status === 'revoked' ? (
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                  )}
                  <span className="font-tabular">{docItem.registryCode || docItem.docNumber}</span>
                  <span>·</span>
                  <span>{t.statuses[docItem.status]}</span>
                </div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white mt-1 truncate">
                  {docItem.title}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {docItem.signedByName || docItem.approverName || docItem.ownerName} · {docItem.department} ·{' '}
                  {formatDateVientiane(docItem.issuedAt || docItem.signedAt || docItem.updatedAt)}
                </p>
              </button>

              {docItem.qrVerifyToken && (
                <Link
                  to={`/verify/${encodeURIComponent(docItem.qrVerifyToken)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-mono font-medium bg-[#F4F7F5] dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:text-[var(--accent-primary)] shrink-0"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[140px]">{docItem.qrVerifyToken}</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
