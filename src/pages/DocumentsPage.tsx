import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Plus, Search } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { formatDateVientiane } from '../i18n/translations';
import type { DocumentStatus, OfficialDocument } from '../types/document';

interface DocumentsPageProps {
  documents: OfficialDocument[];
  loading: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

export function DocumentsPage({
  documents,
  loading,
  searchQuery,
  onSearchChange,
}: DocumentsPageProps) {
  const { t } = useTheme();
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState<DocumentStatus | 'all'>('all');

  const filterTabs: { id: DocumentStatus | 'all'; label: string }[] = [
    { id: 'all', label: t.actions.all },
    { id: 'draft', label: t.statuses.draft },
    { id: 'pending_review', label: t.statuses.pending_review },
    { id: 'pending_approval', label: t.statuses.pending_approval },
    { id: 'approved', label: t.statuses.approved },
    { id: 'registered', label: t.statuses.registered },
  ];

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((docItem) => {
      if (statusFilter !== 'all' && docItem.status !== statusFilter) return false;
      if (!q) return true;
      return (
        docItem.title.toLowerCase().includes(q) ||
        docItem.titleEn.toLowerCase().includes(q) ||
        docItem.docNumber.toLowerCase().includes(q) ||
        docItem.registryCode.toLowerCase().includes(q) ||
        docItem.department.toLowerCase().includes(q)
      );
    });
  }, [documents, searchQuery, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.nav.documents}</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 tabular-nums">
            {filtered.length} / {documents.length}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/documents/new')}
          style={{ backgroundColor: 'var(--accent-primary)' }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{t.actions.newDoc}</span>
        </button>
      </div>

      {/* Mobile Search & Segmented Status Filter */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-3 space-y-3">
        <div className="md:hidden relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.actions.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === tab.id
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Document Table / Responsive Cards */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-gray-100 dark:bg-gray-800 animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="w-8 h-8 text-gray-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
              {t.dashboard.noDocs}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-800 text-xs font-semibold text-gray-500 dark:text-gray-400">
                  <th className="py-3 px-4">Ref</th>
                  <th className="py-3 px-4">{t.aiStudio.subjectLabel}</th>
                  <th className="py-3 px-4 hidden md:table-cell">{t.aiStudio.departmentLabel}</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Date</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
                {filtered.map((docItem) => (
                  <tr
                    key={docItem.id}
                    onClick={() => navigate(`/documents/${docItem.id}`)}
                    className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-tabular text-xs font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">
                      {docItem.registryCode || docItem.docNumber}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-gray-900 dark:text-white line-clamp-1">
                        {docItem.title}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {t.docTypes[docItem.docType]} · {t.priorities[docItem.priority]}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 hidden md:table-cell text-xs text-gray-600 dark:text-gray-300">
                      {docItem.department}
                    </td>
                    <td className="py-3.5 px-4 hidden sm:table-cell text-xs text-gray-500 dark:text-gray-400 tabular-nums whitespace-nowrap">
                      {formatDateVientiane(docItem.updatedAt)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          docItem.status === 'approved' || docItem.status === 'registered'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : docItem.status === 'rejected'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {t.statuses[docItem.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
