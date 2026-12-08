import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Archive, Check, Edit3, ExternalLink, Link2, Search, ShieldAlert, X } from 'lucide-react';
import { DOCUMENT_TYPES } from '../config/documentTypes';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { formatDateVientiane } from '../i18n/translations';
import { updateArchiveMetadata } from '../repositories/DocumentRepository';
import type { DocumentPriority, DocumentType, OfficialDocument } from '../types/document';
import { showErrorAlert, showSuccessToast } from '../utils/swal';

interface ArchivePageProps {
  documents: OfficialDocument[];
  onRefresh?: () => Promise<void>;
}

export function ArchivePage({ documents, onRefresh }: ArchivePageProps) {
  const { profile } = useAuth();
  const { language, t } = useTheme();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'registered' | 'issued' | 'archived' | 'revoked'
  >('all');
  const [typeFilter, setTypeFilter] = useState<DocumentType | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<DocumentPriority | 'all'>('all');
  const [retentionFilter, setRetentionFilter] = useState<'all' | 'lt5' | '5_10' | 'gt10'>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRetention, setEditRetention] = useState<number>(10);
  const [editRelatedStr, setEditRelatedStr] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const canEditArchiveMeta =
    profile?.role === 'reviewer' || profile?.role === 'executive' || profile?.role === 'admin';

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
      if (priorityFilter !== 'all' && d.priority !== priorityFilter) return false;
      const ret = Number(d.retentionYears || 10);
      if (retentionFilter === 'lt5' && ret >= 5) return false;
      if (retentionFilter === '5_10' && (ret < 5 || ret > 10)) return false;
      if (retentionFilter === 'gt10' && ret <= 10) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.registryCode || '').toLowerCase().includes(q) ||
        (d.docNumber || '').toLowerCase().includes(q) ||
        (d.department || '').toLowerCase().includes(q) ||
        (d.relatedDocumentIds || []).some((rid) => rid.toLowerCase().includes(q))
      );
    });
  }, [archivedPool, search, statusFilter, typeFilter, priorityFilter, retentionFilter]);

  const startEdit = (docItem: OfficialDocument) => {
    setEditingId(docItem.id);
    setEditRetention(Number(docItem.retentionYears || 10));
    setEditRelatedStr((docItem.relatedDocumentIds || []).join(', '));
  };

  const handleSaveArchiveMeta = async (docItem: OfficialDocument) => {
    setSavingId(docItem.id);
    try {
      const relatedDocumentIds = editRelatedStr
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20);
      await updateArchiveMetadata(docItem.id, {
        retentionYears: Math.min(99, Math.max(1, Number(editRetention || 10))),
        relatedDocumentIds,
        expectedVersion: docItem.version,
      });
      setEditingId(null);
      await onRefresh?.();
      await showSuccessToast(
        language === 'lo' ? 'ບັນທຶກຂໍ້ມູນການເກັບມ້ຽນສຳເລັດ' : 'Archive metadata updated'
      );
    } catch (err) {
      await showErrorAlert(
        language === 'lo' ? 'ບໍ່ສາມາດບັນທຶກໄດ້' : 'Update Failed',
        err instanceof Error ? err.message : 'Unable to update archive metadata.'
      );
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.nav.archive}</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            {language === 'lo'
              ? 'ຄັງເກັບມ້ຽນເອກະສານທາງການ, ໄລຍະເກັບຮັກສາ, ເອກະສານອ້າງອີງ ແລະ ປະຫວັດການຍົກເລີກ'
              : 'Digital archive of registered, issued, archived, and revoked LHSE records with retention tracking'}
          </p>
        </div>
        <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 tabular-nums">
          {filtered.length} / {archivedPool.length} {language === 'lo' ? 'ສະບັບ' : 'records'}
        </span>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-4 relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.actions.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          />
        </div>
        <div className="md:col-span-3">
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
        <div className="md:col-span-2">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as 'all' | 'registered' | 'issued' | 'archived' | 'revoked'
              )
            }
            className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          >
            <option value="all">{t.actions.all}</option>
            <option value="registered">{t.statuses.registered}</option>
            <option value="issued">{t.statuses.issued}</option>
            <option value="archived">{t.statuses.archived}</option>
            <option value="revoked">{t.statuses.revoked}</option>
          </select>
        </div>
        <div className="md:col-span-1">
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as DocumentPriority | 'all')}
            aria-label="Confidentiality"
            className="w-full px-2.5 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          >
            <option value="all">{language === 'lo' ? 'ລະດັບລັບ' : 'Priority'}</option>
            <option value="normal">{t.priorities.normal}</option>
            <option value="urgent">{t.priorities.urgent}</option>
            <option value="confidential">{t.priorities.confidential}</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <select
            value={retentionFilter}
            onChange={(e) =>
              setRetentionFilter(e.target.value as 'all' | 'lt5' | '5_10' | 'gt10')
            }
            aria-label="Retention"
            className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          >
            <option value="all">{language === 'lo' ? 'ອາຍຸເກັບຮັກສາ' : 'All Retention'}</option>
            <option value="lt5">&lt; 5 {language === 'lo' ? 'ປີ' : 'yrs'}</option>
            <option value="5_10">5–10 {language === 'lo' ? 'ປີ' : 'yrs'}</option>
            <option value="gt10">&gt; 10 {language === 'lo' ? 'ປີ' : 'yrs'}</option>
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
          {filtered.map((docItem) => {
            const isEditing = editingId === docItem.id;
            const retentionYears = Number(docItem.retentionYears || 10);
            const relatedIds = docItem.relatedDocumentIds || [];
            return (
              <div
                key={docItem.id}
                className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => navigate(`/documents/${docItem.id}`)}
                    className="min-w-0 flex-1 text-left"
                  >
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
                      {docItem.priority === 'confidential' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                          <ShieldAlert className="w-3 h-3" />
                          {t.priorities.confidential}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-lg text-[11px] font-medium bg-[#F4F7F5] dark:bg-gray-800 text-gray-600 dark:text-gray-300 tabular-nums">
                        {language === 'lo' ? `ເກັບ ${retentionYears} ປີ` : `Retention: ${retentionYears}y`}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-gray-900 dark:text-white mt-1.5 truncate">
                      {docItem.title}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                      {t.docTypes[docItem.docType]} · {docItem.department} ·{' '}
                      {formatDateVientiane(docItem.issuedAt || docItem.updatedAt)}
                    </p>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {canEditArchiveMeta && !isEditing && (
                      <button
                        type="button"
                        onClick={() => startEdit(docItem)}
                        title={language === 'lo' ? 'ແກ້ໄຂຂໍ້ມູນເກັບມ້ຽນ' : 'Edit retention & links'}
                        className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate(`/documents/${docItem.id}`)}
                      aria-label="Open document"
                      className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {relatedIds.length > 0 && !isEditing && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-gray-100 dark:border-gray-800">
                    <span className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                      <Link2 className="w-3 h-3" />
                      {language === 'lo' ? 'ເອກະສານກ່ຽວຂ້ອງ:' : 'Related:'}
                    </span>
                    {relatedIds.map((rid) => (
                      <button
                        key={rid}
                        type="button"
                        onClick={() => navigate(`/documents/${rid}`)}
                        className="px-2 py-0.5 rounded-lg text-[11px] font-mono bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:underline"
                      >
                        {rid}
                      </button>
                    ))}
                  </div>
                )}

                {isEditing && (
                  <div className="pt-3 border-t border-gray-100 dark:border-gray-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                        {language === 'lo' ? 'ອາຍຸເກັບຮັກສາ (ປີ)' : 'Retention (Years)'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={editRetention}
                        onChange={(e) => setEditRetention(Number(e.target.value || 10))}
                        className="w-full px-3 py-1.5 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 tabular-nums"
                      />
                    </div>
                    <div className="md:col-span-6">
                      <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                        {language === 'lo'
                          ? 'ID ເອກະສານກ່ຽວຂ້ອງ (ຂັ້ນດ້ວຍໝາຍຈຸດ)'
                          : 'Related Document IDs (comma-separated)'}
                      </label>
                      <input
                        type="text"
                        value={editRelatedStr}
                        onChange={(e) => setEditRelatedStr(e.target.value)}
                        placeholder="doc_abc123, doc_xyz456"
                        className="w-full px-3 py-1.5 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 font-mono"
                      />
                    </div>
                    <div className="md:col-span-3 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium border border-gray-200 dark:border-gray-700"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{t.actions.cancel}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveArchiveMeta(docItem)}
                        disabled={savingId === docItem.id}
                        style={{ backgroundColor: 'var(--accent-primary)' }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-white disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{savingId === docItem.id ? '...' : t.actions.save}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
