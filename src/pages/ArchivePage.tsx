import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Archive, ExternalLink, Search } from 'lucide-react';
import { DOCUMENT_TYPES } from '../config/documentTypes';
import { useTheme } from '../contexts/ThemeContext';
import { formatDateVientiane } from '../i18n/translations';
import type { DocumentType, OfficialDocument } from '../types/document';

export function ArchivePage({ documents }: { documents: OfficialDocument[] }) {
  const { language, t } = useTheme();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'issued' | 'archived' | 'revoked'>('all');
  const [typeFilter, setTypeFilter] = useState<DocumentType | 'all'>('all');

  const archivedPool = useMemo(
    () =>
      documents.filter(
        (d) =>
          d.status === 'archived' ||
          d.status === 'issued' ||
          d.status === 'revoked' ||
          d.status === 'registered'
      ),
    [documents]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return archivedPool.filter((d) => {
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (typeFilter !== 'all' && d.docType !== typeFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.registryCode || '').toLowerCase().includes(q) ||
        (d.docNumber || '').toLowerCase().includes(q) ||
        (d.department || '').toLowerCase().includes(q)
      );
    });
  }, [archivedPool, search, statusFilter, typeFilter]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.nav.archive}</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          {language === 'lo'
            ? 'ຄັງເກັບມ້ຽນເອກະສານທາງການ, ສະບັບອອກແລ້ວ ແລະ ປະຫວັດການຍົກເລີກເອກະສານ'
            : 'Permanent digital archive of registered, issued, archived, and revoked LHSE records'}
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.actions.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          />
        </div>
        <div className="md:col-span-4">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as DocumentType | 'all')}
            className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          >
            <option value="all">{language === 'lo' ? 'ທຸກປະເພດ' : 'All Types'}</option>
            {DOCUMENT_TYPES.map((dt) => (
              <option key={dt.id} value={dt.id}>
                {language === 'lo' ? dt.nameLo : dt.nameEn}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'issued' | 'archived' | 'revoked')
            }
            className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          >
            <option value="all">{t.actions.all}</option>
            <option value="issued">{t.statuses.issued}</option>
            <option value="archived">{t.statuses.archived}</option>
            <option value="revoked">{t.statuses.revoked}</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-10 text-center">
          <Archive className="w-8 h-8 text-gray-400 mx-auto mb-2" />
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {language === 'lo' ? 'ບໍ່ມີເອກະສານໃນຄັງເກັບມ້ຽນ' : 'No archived records found'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((docItem) => (
            <button
              key={docItem.id}
              type="button"
              onClick={() => navigate(`/documents/${docItem.id}`)}
              className="w-full text-left bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4 flex items-center justify-between gap-4 hover:border-[var(--accent-primary)] transition-colors"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-tabular font-semibold text-gray-600 dark:text-gray-300">
                    {docItem.registryCode || docItem.docNumber}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold ${
                      docItem.status === 'revoked'
                        ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                        : docItem.status === 'issued'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-300'
                    }`}
                  >
                    {t.statuses[docItem.status]}
                  </span>
                </div>
                <p className="text-sm font-bold text-gray-900 dark:text-white mt-1 truncate">
                  {docItem.title}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                  {t.docTypes[docItem.docType]} · {docItem.department} ·{' '}
                  {formatDateVientiane(docItem.issuedAt || docItem.updatedAt)}
                </p>
              </div>
              <ExternalLink className="w-4 h-4 text-gray-400 shrink-0" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
