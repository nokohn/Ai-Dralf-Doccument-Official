import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import JSZip from 'jszip';
import {
  Archive,
  BookTemplate,
  Copy,
  Edit3,
  Eye,
  FilePlus2,
  FileUp,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import DOMPurify from 'dompurify';
import { DOCUMENT_TYPES } from '../config/documentTypes';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import {
  createTemplate,
  deleteTemplate,
  listTemplates,
  updateTemplate,
} from '../repositories/DocumentRepository';
import { LHSE_DEPARTMENTS, type DocumentTemplate, type DocumentType } from '../types/document';
import { showConfirmDialog, showErrorAlert, showSuccessToast } from '../utils/swal';

function parseDocxXmlToHtml(xmlText: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagName('w:p'));
  const htmlParts: string[] = [];

  for (const p of paragraphs) {
    const texts = Array.from(p.getElementsByTagName('w:t')).map((t) => t.textContent || '');
    const joined = texts.join('').trim();
    if (!joined) continue;
    const escaped = joined
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const pStyle = p.getElementsByTagName('w:pStyle')[0]?.getAttribute('w:val') || '';
    if (/Heading1|Title/i.test(pStyle)) {
      htmlParts.push(`<h2>${escaped}</h2>`);
    } else if (/Heading2|Heading3|Subtitle/i.test(pStyle)) {
      htmlParts.push(`<h3>${escaped}</h3>`);
    } else {
      htmlParts.push(`<p>${escaped}</p>`);
    }
  }
  return htmlParts.join('') || '<p></p>';
}

export function TemplatesPage() {
  const { profile } = useAuth();
  const { language, t } = useTheme();
  const navigate = useNavigate();

  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<DocumentType | 'all'>('all');
  const [showArchived, setShowArchived] = useState(false);

  const [editingTpl, setEditingTpl] = useState<Partial<DocumentTemplate> | null>(null);
  const [previewTpl, setPreviewTpl] = useState<DocumentTemplate | null>(null);
  const [saving, setSaving] = useState(false);

  const canManage = profile?.role === 'admin' || profile?.role === 'reviewer' || profile?.role === 'executive';

  const loadAll = async () => {
    setLoading(true);
    try {
      const res = await listTemplates();
      setTemplates(res);
    } catch (err) {
      console.error('Failed to load templates:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  // Standard built-in fallback templates covering key LHSE document types when collection is empty
  const builtInPresets: DocumentTemplate[] = useMemo(
    () =>
      DOCUMENT_TYPES.slice(0, 8).map((def, idx) => ({
        id: `preset_${def.id}_${idx}`,
        nameLo: `${def.nameLo} (ມາດຕະຖານ LHSE)`,
        nameEn: `${def.nameEn} (LHSE Standard)`,
        docType: def.id,
        department: LHSE_DEPARTMENTS[0].lo,
        defaultRecipient:
          language === 'lo' ? 'ທ່ານ ຜູ້ອຳນວຍການໃຫຍ່ LHSE' : 'Managing Director, LHSE',
        descriptionLo: def.descriptionLo,
        descriptionEn: def.descriptionEn,
        structureHtml: language === 'lo' ? def.starterHtmlLo : def.starterHtmlEn,
        placeholders: ['{{RECIPIENT}}', '{{DATE}}', '{{REFERENCE}}'],
        requiredFields: [...def.requiredFields],
        version: 1,
        published: true,
        archived: false,
        createdBy: 'system',
      })),
    [language]
  );

  const sourceList = templates.length > 0 ? templates : builtInPresets;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sourceList.filter((tpl) => {
      if (!showArchived && tpl.archived) return false;
      if (typeFilter !== 'all' && tpl.docType !== typeFilter) return false;
      if (!q) return true;
      return (
        tpl.nameLo.toLowerCase().includes(q) ||
        tpl.nameEn.toLowerCase().includes(q) ||
        tpl.descriptionLo.toLowerCase().includes(q) ||
        tpl.descriptionEn.toLowerCase().includes(q) ||
        tpl.department.toLowerCase().includes(q)
      );
    });
  }, [sourceList, search, typeFilter, showArchived]);

  const openNewModal = () => {
    setEditingTpl({
      nameLo: '',
      nameEn: '',
      docType: 'official_letter',
      department: LHSE_DEPARTMENTS[0].lo,
      defaultRecipient: 'ທ່ານ ຜູ້ອຳນວຍການໃຫຍ່ LHSE',
      descriptionLo: '',
      descriptionEn: '',
      structureHtml: DOCUMENT_TYPES[0].starterHtmlLo,
      placeholders: ['{{RECIPIENT}}', '{{DATE}}'],
      requiredFields: ['title', 'department', 'recipient', 'contentHtml'],
      version: 1,
      published: true,
      archived: false,
    });
  };

  const handleImportDocxTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingTpl) return;
    if (!file.name.toLowerCase().endsWith('.docx')) {
      await showErrorAlert('Invalid File', 'Please select a .docx template file.');
      return;
    }
    try {
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const xmlFile = zip.file('word/document.xml');
      if (!xmlFile) {
        throw new Error('word/document.xml not found in DOCX package');
      }
      const xml = await xmlFile.async('string');
      const html = DOMPurify.sanitize(parseDocxXmlToHtml(xml));
      setEditingTpl((prev) => ({
        ...prev,
        structureHtml: html,
        nameEn: prev?.nameEn || file.name.replace(/\.docx$/i, ''),
      }));
      await showSuccessToast(
        language === 'lo' ? 'ນຳເຂົ້າເນື້ອໃນ DOCX ສຳເລັດ' : 'Imported DOCX layout'
      );
    } catch (err) {
      await showErrorAlert(
        'DOCX Import Error',
        err instanceof Error ? err.message : 'Unable to parse DOCX file.'
      );
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTpl || !profile) return;
    if (!editingTpl.nameLo?.trim() && !editingTpl.nameEn?.trim()) {
      await showErrorAlert('Validation', 'Please provide a template name.');
      return;
    }
    setSaving(true);
    try {
      const sanitizedHtml = DOMPurify.sanitize(editingTpl.structureHtml || '<p></p>');
      if (editingTpl.id && !editingTpl.id.startsWith('preset_')) {
        await updateTemplate(editingTpl.id, {
          nameLo: editingTpl.nameLo || editingTpl.nameEn || '',
          nameEn: editingTpl.nameEn || editingTpl.nameLo || '',
          docType: editingTpl.docType || 'official_letter',
          department: editingTpl.department || LHSE_DEPARTMENTS[0].lo,
          defaultRecipient: editingTpl.defaultRecipient || '',
          descriptionLo: editingTpl.descriptionLo || '',
          descriptionEn: editingTpl.descriptionEn || '',
          structureHtml: sanitizedHtml,
          placeholders: editingTpl.placeholders || [],
          requiredFields: editingTpl.requiredFields || ['title', 'contentHtml'],
          version: Number(editingTpl.version || 1) + 1,
          published: editingTpl.published ?? true,
          archived: editingTpl.archived ?? false,
        });
        await showSuccessToast(
          language === 'lo' ? 'ອັບເດດແບບຟອມ (ເວີຊັນໃໝ່) ສຳເລັດ' : 'Template updated (version incremented)'
        );
      } else {
        const newId = `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await createTemplate({
          id: newId,
          nameLo: editingTpl.nameLo || editingTpl.nameEn || 'ແບບຟອມໃໝ່',
          nameEn: editingTpl.nameEn || editingTpl.nameLo || 'New Template',
          docType: editingTpl.docType || 'official_letter',
          department: editingTpl.department || LHSE_DEPARTMENTS[0].lo,
          defaultRecipient: editingTpl.defaultRecipient || '',
          descriptionLo: editingTpl.descriptionLo || '',
          descriptionEn: editingTpl.descriptionEn || '',
          structureHtml: sanitizedHtml,
          placeholders: editingTpl.placeholders || [],
          requiredFields: editingTpl.requiredFields || ['title', 'contentHtml'],
          version: 1,
          published: editingTpl.published ?? true,
          archived: false,
          createdBy: profile.uid,
        });
        await showSuccessToast(language === 'lo' ? 'ສ້າງແບບຟອມໃໝ່ສຳເລັດ' : 'Template created');
      }
      setEditingTpl(null);
      await loadAll();
    } catch (err) {
      await showErrorAlert('Save Failed', err instanceof Error ? err.message : 'Unable to save template.');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (tpl: DocumentTemplate) => {
    if (!profile) return;
    try {
      const copyId = `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await createTemplate({
        ...tpl,
        id: copyId,
        nameLo: `${tpl.nameLo} (ສຳເນົາ)`,
        nameEn: `${tpl.nameEn} (Copy)`,
        version: 1,
        published: true,
        archived: false,
        createdBy: profile.uid,
      });
      await loadAll();
      await showSuccessToast(language === 'lo' ? 'ສຳເນົາແບບຟອມສຳເລັດ' : 'Template duplicated');
    } catch (err) {
      await showErrorAlert('Duplicate Failed', err instanceof Error ? err.message : 'Unable to copy.');
    }
  };

  const handleToggleArchive = async (tpl: DocumentTemplate) => {
    if (tpl.id.startsWith('preset_')) return;
    try {
      await updateTemplate(tpl.id, { archived: !tpl.archived });
      await loadAll();
    } catch (err) {
      await showErrorAlert('Error', err instanceof Error ? err.message : 'Failed to update template.');
    }
  };

  const handleDelete = async (tpl: DocumentTemplate) => {
    if (tpl.id.startsWith('preset_')) return;
    const ok = await showConfirmDialog({
      title: language === 'lo' ? 'ລຶບແບບຟອມນີ້?' : 'Delete Template?',
      text: tpl.nameLo || tpl.nameEn,
      confirmText: language === 'lo' ? 'ລຶບ' : 'Delete',
      cancelText: t.actions.cancel,
      icon: 'warning',
    });
    if (!ok) return;
    try {
      await deleteTemplate(tpl.id);
      await loadAll();
    } catch (err) {
      await showErrorAlert('Delete Error', err instanceof Error ? err.message : 'Unable to delete.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.nav.templates}</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            {language === 'lo'
              ? 'ຄັງແບບຟອມທາງການ 21 ປະເພດຂອງ LHSE — ຮອງຮັບເວີຊັນ ແລະ ນຳເຂົ້າ DOCX'
              : 'Versioned LHSE template library across 21 official document types with DOCX import'}
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openNewModal}
            style={{ backgroundColor: 'var(--accent-primary)' }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{language === 'lo' ? 'ສ້າງແບບຟອມໃໝ່' : 'New Template'}</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
        <div className="sm:col-span-5 relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={language === 'lo' ? 'ຄົ້ນຫາຊື່ແບບຟອມ...' : 'Search templates...'}
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          />
        </div>
        <div className="sm:col-span-4">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as DocumentType | 'all')}
            className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          >
            <option value="all">
              {t.actions.all} ({DOCUMENT_TYPES.length} types)
            </option>
            {DOCUMENT_TYPES.map((dt) => (
              <option key={dt.id} value={dt.id}>
                {language === 'lo' ? dt.nameLo : dt.nameEn}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3 flex items-center justify-end">
          <label className="inline-flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-gray-300 text-[var(--accent-primary)]"
            />
            <span>{language === 'lo' ? 'ສະແດງແບບຟອມເກັບມ້ຽນ' : 'Show Archived'}</span>
          </label>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-48 rounded-2xl bg-white dark:bg-[#1F2937] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-10 text-center">
          <BookTemplate className="w-8 h-8 text-gray-400 mx-auto mb-2" />
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {language === 'lo' ? 'ບໍ່ພົບແບບຟອມທີ່ກົງກັບເງື່ອນໄຂ' : 'No templates match your filters'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-gray-500 dark:text-gray-400 mb-2">
                  <span className="truncate font-medium text-[var(--accent-primary)] dark:text-emerald-400">
                    {t.docTypes[tpl.docType]}
                  </span>
                  <span className="font-mono text-[11px] shrink-0">v{tpl.version || 1}</span>
                </div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white line-clamp-1">
                  {language === 'lo' ? tpl.nameLo : tpl.nameEn}
                </h3>
                <p className="text-xs text-gray-600 dark:text-gray-300 mt-1.5 leading-relaxed line-clamp-2">
                  {language === 'lo' ? tpl.descriptionLo : tpl.descriptionEn}
                </p>
                {tpl.archived && (
                  <p className="text-[11px] font-semibold text-amber-600 mt-1.5">Archived</p>
                )}
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => navigate('/documents/new', { state: { template: tpl } })}
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                  className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2 hover:opacity-95"
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>{language === 'lo' ? 'ໃຊ້ແບບຟອມນີ້' : 'Use Template'}</span>
                </button>

                <div className="flex items-center justify-between gap-1 pt-1">
                  <button
                    type="button"
                    onClick={() => setPreviewTpl(tpl)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{language === 'lo' ? 'ເບິ່ງ' : 'Preview'}</span>
                  </button>

                  {canManage && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDuplicate(tpl)}
                        title="Duplicate"
                        className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {!tpl.id.startsWith('preset_') && (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditingTpl(tpl)}
                            title="Edit"
                            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleArchive(tpl)}
                            title={tpl.archived ? 'Restore' : 'Archive'}
                            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                          {profile?.role === 'admin' && (
                            <button
                              type="button"
                              onClick={() => handleDelete(tpl)}
                              title="Delete"
                              className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview Modal */}
      {previewTpl && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  {language === 'lo' ? previewTpl.nameLo : previewTpl.nameEn}
                </h3>
                <p className="text-xs text-gray-500">
                  {t.docTypes[previewTpl.docType]} · v{previewTpl.version || 1}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTpl(null)}
                className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div
              className="p-6 overflow-y-auto prose prose-sm dark:prose-invert max-w-none"
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(previewTpl.structureHtml) }}
            />
          </div>
        </div>
      )}

      {/* Create / Edit Template Modal */}
      {editingTpl && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveTemplate}
            className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                {editingTpl.id
                  ? language === 'lo'
                    ? 'ແກ້ໄຂແບບຟອມ (ສ້າງເວີຊັນໃໝ່)'
                    : 'Edit Template (Increments Version)'
                  : language === 'lo'
                  ? 'ສ້າງແບບຟອມໃໝ່'
                  : 'Create Official Template'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingTpl(null)}
                className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">ຊື່ແບບຟອມ (ລາວ)</label>
                  <input
                    type="text"
                    required
                    value={editingTpl.nameLo || ''}
                    onChange={(e) => setEditingTpl((p) => ({ ...p, nameLo: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Template Name (English)</label>
                  <input
                    type="text"
                    value={editingTpl.nameEn || ''}
                    onChange={(e) => setEditingTpl((p) => ({ ...p, nameEn: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    {language === 'lo' ? 'ປະເພດເອກະສານ (21 ປະເພດ)' : 'Document Type'}
                  </label>
                  <select
                    value={editingTpl.docType || 'official_letter'}
                    onChange={(e) =>
                      setEditingTpl((p) => ({ ...p, docType: e.target.value as DocumentType }))
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                  >
                    {DOCUMENT_TYPES.map((dt) => (
                      <option key={dt.id} value={dt.id}>
                        {language === 'lo' ? dt.nameLo : dt.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.profile.department}</label>
                  <select
                    value={editingTpl.department || LHSE_DEPARTMENTS[0].lo}
                    onChange={(e) => setEditingTpl((p) => ({ ...p, department: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                  >
                    {LHSE_DEPARTMENTS.map((d) => (
                      <option key={d.id} value={d.lo}>
                        {language === 'lo' ? d.lo : d.en}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {language === 'lo' ? 'ຜູ້ຮັບເລີ່ມຕົ້ນ' : 'Default Recipient'}
                </label>
                <input
                  type="text"
                  value={editingTpl.defaultRecipient || ''}
                  onChange={(e) => setEditingTpl((p) => ({ ...p, defaultRecipient: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">ຄຳອະທິບາຍ (ລາວ)</label>
                  <input
                    type="text"
                    value={editingTpl.descriptionLo || ''}
                    onChange={(e) => setEditingTpl((p) => ({ ...p, descriptionLo: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Description (EN)</label>
                  <input
                    type="text"
                    value={editingTpl.descriptionEn || ''}
                    onChange={(e) => setEditingTpl((p) => ({ ...p, descriptionEn: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold">
                    {language === 'lo' ? 'ໂຄງສ້າງເນື້ອໃນ (HTML)' : 'Template Structure (HTML)'}
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-gray-200 dark:border-gray-700 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800">
                    <FileUp className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                    <span>{language === 'lo' ? 'ນຳເຂົ້າ .docx' : 'Import .docx'}</span>
                    <input
                      type="file"
                      accept=".docx"
                      onChange={handleImportDocxTemplate}
                      className="hidden"
                    />
                  </label>
                </div>
                <textarea
                  rows={7}
                  value={editingTpl.structureHtml || ''}
                  onChange={(e) => setEditingTpl((p) => ({ ...p, structureHtml: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-gray-100 dark:border-gray-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTpl(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium border border-gray-200 dark:border-gray-700"
              >
                {t.actions.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                style={{ backgroundColor: 'var(--accent-primary)' }}
                className="px-5 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-60"
              >
                {saving ? '...' : t.actions.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
