import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Lock, Plus, Search } from 'lucide-react';
import { DOCUMENT_TYPES } from '../config/documentTypes';
import { WORKFLOW_STATUS_IDS, type DocumentStatus } from '../config/workflowMatrix';
import { useTheme } from '../contexts/ThemeContext';
import { formatDateVientiane } from '../i18n/translations';
import type { DocumentType, OfficialDocument } from '../types/document';

interface DocumentsPageProps {
  documents: OfficialDocument[];
  loading: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

function getStatusBadgeClass(status: DocumentStatus): string {
  switch (status) {
    case 'approved':
    case 'signed':
    case 'registered':
    case 'issued':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300';
    case 'archived':
      return 'bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-300';
    case 'rejected':
    case 'revoked':
      return 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300';
    case 'returned_for_revision':
      return 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300';
    case 'draft':
      return 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300';
    default:
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300';
  }
}

export function DocumentsPage({
  documents,
  loading,
  searchQuery,
  onSearchChange,
}: DocumentsPageProps) {
  const { language, t } = useTheme();
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState<DocumentStatus | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<DocumentType | 'all'>('all');

  const quickStatuses: (DocumentStatus | 'all')[] = [
    'all',
    'draft',
    'submitted',
    'pending_review',
    'pending_approval',
    'returned_for_revision',
    'approved',
    'pending_signature',
    'signed',
    'registered',
    'issued',
    'archived',
    'revoked',
  ];

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((docItem) => {
      if (statusFilter !== 'all' && docItem.status !== statusFilter) return false;
      if (typeFilter !== 'all' && docItem.docType !== typeFilter) return false;
      if (!q) return true;
      return (
        docItem.title.toLowerCase().includes(q) ||
        (docItem.titleEn || '').toLowerCase().includes(q) ||
        (docItem.docNumber || '').toLowerCase().includes(q) ||
        (docItem.registryCode || '').toLowerCase().includes(q) ||
        (docItem.department || '').toLowerCase().includes(q) ||
        (docItem.ownerName || '').toLowerCase().includes(q)
      );
    });
  }, [documents, searchQuery, statusFilter, typeFilter]);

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

      {/* Filters & Search */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-3.5 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 md:hidden relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.actions.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            />
          </div>

          <div className="md:col-span-6">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as DocumentType | 'all')}
              className="w-full px-3 py-2 text-xs rounded-xl bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            >
              <option value="all">
                {language === 'lo' ? 'ທຸກປະເພດເອກະສານ (21)' : 'All Document Types (21)'}
              </option>
              {DOCUMENT_TYPES.map((dt) => (
                <option key={dt.id} value={dt.id}>
                  {language === 'lo' ? dt.nameLo : dt.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-6 sm:hidden">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as DocumentStatus | 'all')}
              className="w-full px-3 py-2 text-xs rounded-xl bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            >
              <option value="all">{t.actions.all}</option>
              {WORKFLOW_STATUS_IDS.map((st) => (
                <option key={st} value={st}>
                  {t.statuses[st]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-1.5 overflow-x-auto pb-1">
          {quickStatuses.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === st
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              {st === 'all' ? t.actions.all : t.statuses[st]}
            </button>
          ))}
        </div>
      </div>

      {/* Document List (Desktop Table + Mobile Cards) */}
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
          <>
            {/* Mobile Card View (<640px) */}
            <div className="sm:hidden divide-y divide-gray-100 dark:divide-gray-800">
              {filtered.map((docItem) => (
                <button
                  key={docItem.id}
                  type="button"
                  onClick={() => navigate(`/documents/${docItem.id}`)}
                  className="w-full text-left p-4 space-y-2 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-tabular text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                      {docItem.registryCode || docItem.docNumber}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold ${getStatusBadgeClass(
                        docItem.status
                      )}`}
                    >
                      {t.statuses[docItem.status]}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-gray-900 dark:text-white line-clamp-2">
                    {docItem.title}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                    {t.docTypes[docItem.docType]} · {docItem.department} ·{' '}
                    {formatDateVientiane(docItem.updatedAt)}
                  </p>
                </button>
              ))}
            </div>

            {/* Desktop/Tablet Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800 text-xs font-semibold text-gray-500 dark:text-gray-400">
                    <th className="py-3 px-4">Ref</th>
                    <th className="py-3 px-4">{t.aiStudio.subjectLabel}</th>
                    <th className="py-3 px-4 hidden md:table-cell">{t.aiStudio.departmentLabel}</th>
                    <th className="py-3 px-4">Date</th>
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
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="flex items-center gap-1.5">
                          {docItem.priority === 'confidential' && (
                            <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          )}
                          <p className="font-semibold text-gray-900 dark:text-white line-clamp-1">
                            {docItem.title}
                          </p>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                          {t.docTypes[docItem.docType] || docItem.docType} ·{' '}
                          {t.priorities[docItem.priority]} · v{docItem.version || 1}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 hidden md:table-cell text-xs text-gray-600 dark:text-gray-300">
                        {docItem.department}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-gray-500 dark:text-gray-400 tabular-nums whitespace-nowrap">
                        {formatDateVientiane(docItem.updatedAt)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-lg text-xs font-semibold ${getStatusBadgeClass(
                            docItem.status
                          )}`}
                        >
                          {t.statuses[docItem.status]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
