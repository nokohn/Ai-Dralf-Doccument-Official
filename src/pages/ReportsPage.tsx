import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Download, Printer, Sparkles } from 'lucide-react';
import { DOCUMENT_TYPES } from '../config/documentTypes';
import { WORKFLOW_STATUS_IDS, type DocumentStatus } from '../config/workflowMatrix';
import { useTheme } from '../contexts/ThemeContext';
import { formatDateVientiane } from '../i18n/translations';
import { LHSE_DEPARTMENTS, type DocumentType, type OfficialDocument } from '../types/document';

function toDateObj(input: unknown): Date | null {
  if (!input) return null;
  if (
    typeof input === 'object' &&
    input !== null &&
    'toDate' in input &&
    typeof (input as { toDate: () => Date }).toDate === 'function'
  ) {
    return (input as { toDate: () => Date }).toDate();
  }
  const d = input instanceof Date ? input : new Date(String(input));
  return Number.isNaN(d.getTime()) ? null : d;
}

const CHART_COLORS = ['#087C60', '#0EA5E9', '#F59E0B', '#6366F1', '#10B981', '#EF4444'];

export function ReportsPage({ documents }: { documents: OfficialDocument[] }) {
  const { language, t } = useTheme();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<DocumentType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<DocumentStatus | 'all'>('all');

  const filtered = useMemo(() => {
    const startMs = fromDate ? new Date(fromDate).getTime() : null;
    const endMs = toDate ? new Date(`${toDate}T23:59:59`).getTime() : null;

    return documents.filter((doc) => {
      if (deptFilter !== 'all' && doc.department !== deptFilter) return false;
      if (typeFilter !== 'all' && doc.docType !== typeFilter) return false;
      if (statusFilter !== 'all' && doc.status !== statusFilter) return false;
      const created = toDateObj(doc.createdAt) || toDateObj(doc.updatedAt);
      if (created) {
        const ms = created.getTime();
        if (startMs !== null && ms < startMs) return false;
        if (endMs !== null && ms > endMs) return false;
      }
      return true;
    });
  }, [documents, fromDate, toDate, deptFilter, typeFilter, statusFilter]);

  const metrics = useMemo(() => {
    const total = filtered.length;
    const issuedOrRegistered = filtered.filter(
      (d) => d.status === 'signed' || d.status === 'registered' || d.status === 'issued' || d.status === 'archived'
    ).length;
    const aiCount = filtered.filter((d) => d.aiAssisted).length;
    const aiRate = total > 0 ? Math.round((aiCount / total) * 100) : 0;

    let turnaroundSumHours = 0;
    let turnaroundCount = 0;
    let retentionSum = 0;
    let overdueCount = 0;
    const now = Date.now();
    const terminalStatuses = new Set(['signed', 'registered', 'issued', 'archived', 'revoked', 'rejected']);

    filtered.forEach((d) => {
      const start = toDateObj(d.createdAt);
      const end = toDateObj(d.signedAt) || toDateObj(d.issuedAt);
      if (start && end && end.getTime() >= start.getTime()) {
        turnaroundSumHours += (end.getTime() - start.getTime()) / (1000 * 60 * 60);
        turnaroundCount += 1;
      }
      retentionSum += Number(d.retentionYears || 10);
      if (d.dueDate && !terminalStatuses.has(d.status)) {
        const dueMs = new Date(`${d.dueDate}T23:59:59`).getTime();
        if (!Number.isNaN(dueMs) && dueMs < now) overdueCount += 1;
      }
    });
    const avgTurnaroundHours =
      turnaroundCount > 0 ? (turnaroundSumHours / turnaroundCount).toFixed(1) : '—';
    const avgRetentionYears = total > 0 ? (retentionSum / total).toFixed(1) : '—';

    return { total, issuedOrRegistered, aiCount, aiRate, avgTurnaroundHours, avgRetentionYears, overdueCount };
  }, [filtered]);

  const monthlyData = useMemo(() => {
    const buckets = new Map<string, { month: string; total: number; ai: number }>();
    filtered.forEach((doc) => {
      const d = toDateObj(doc.createdAt) || toDateObj(doc.updatedAt) || new Date();
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const existing = buckets.get(key) || { month: key, total: 0, ai: 0 };
      existing.total += 1;
      if (doc.aiAssisted) existing.ai += 1;
      buckets.set(key, existing);
    });
    return Array.from(buckets.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [filtered]);

  const deptData = useMemo(() => {
    const counts = new Map<string, number>();
    filtered.forEach((doc) => {
      const dept = doc.department || 'Other';
      counts.set(dept, (counts.get(dept) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([name, count]) => ({
        name: name.length > 22 ? `${name.slice(0, 20)}…` : name,
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [filtered]);

  const statusData = useMemo(() => {
    const counts = new Map<string, number>();
    filtered.forEach((doc) => {
      const label = t.statuses[doc.status] || doc.status;
      counts.set(label, (counts.get(label) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, value]) => ({ name, value }));
  }, [filtered, t]);

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'DocNumber',
      'RegistryCode',
      'Title',
      'Type',
      'Department',
      'Status',
      'Priority',
      'RetentionYears',
      'DueDate',
      'Owner',
      'AIAssisted',
      'SignedAt',
      'UpdatedAt',
    ];
    const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
    const rows = filtered.map((d) => [
      d.id,
      d.docNumber,
      d.registryCode || '',
      d.title,
      t.docTypes[d.docType] || d.docType,
      d.department,
      t.statuses[d.status] || d.status,
      d.priority,
      String(d.retentionYears || 10),
      d.dueDate || '',
      d.ownerName,
      d.aiAssisted ? 'Yes' : 'No',
      d.signedAt || '',
      formatDateVientiane(d.updatedAt),
    ]);
    const csvContent =
      '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `LHSE_Document_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.nav.reports}</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            {language === 'lo'
              ? 'ວິເຄາະສະຖິຕິເອກະສານຈາກຖານຂໍ້ມູນຈິງ · CSV (UTF-8 BOM ສຳລັບພາສາລາວ) ແລະ Browser Print-to-PDF'
              : 'Live operational analytics from Firestore · CSV (UTF-8 BOM for Lao script) & Browser Print-to-PDF'}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            style={{ backgroundColor: 'var(--accent-primary)' }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white hover:opacity-95"
          >
            <Download className="w-4 h-4" />
            <span>{t.actions.exportCsv}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1F2937] text-gray-800 dark:text-gray-100"
          >
            <Printer className="w-4 h-4" />
            <span>{t.actions.printPdf}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-gray-500 mb-1">
            {language === 'lo' ? 'ຈາກວັນທີ' : 'From Date'}
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-gray-500 mb-1">
            {language === 'lo' ? 'ເຖິງວັນທີ' : 'To Date'}
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-gray-500 mb-1">
            {t.profile.department}
          </label>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          >
            <option value="all">{t.actions.all}</option>
            {LHSE_DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.lo}>
                {language === 'lo' ? d.lo : d.en}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-gray-500 mb-1">
            {language === 'lo' ? 'ປະເພດ' : 'Type'}
          </label>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as DocumentType | 'all')}
            className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          >
            <option value="all">{t.actions.all}</option>
            {DOCUMENT_TYPES.map((dt) => (
              <option key={dt.id} value={dt.id}>
                {language === 'lo' ? dt.nameLo : dt.nameEn}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-gray-500 mb-1">
            {language === 'lo' ? 'ສະຖານະ' : 'Status'}
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as DocumentStatus | 'all')}
            className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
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

      {/* Live Metrics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4">
          <p className="text-xs text-gray-500 dark:text-gray-400">{t.dashboard.totalDocs}</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1 tabular-nums">
            {metrics.total}
          </p>
        </div>
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {t.dashboard.registeredDocs}
          </p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {metrics.issuedOrRegistered}
          </p>
        </div>
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4">
          <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span>{t.dashboard.aiDrafted}</span>
          </p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1 tabular-nums">
            {metrics.aiCount} ({metrics.aiRate}%)
          </p>
        </div>
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {language === 'lo' ? 'ເວລາສະເລ່ຍເຖິງການລົງນາມ (ຊົ່ວໂມງ)' : 'Avg Sign Turnaround (hrs)'}
          </p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1 tabular-nums">
            {metrics.avgTurnaroundHours}
          </p>
        </div>
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {language === 'lo' ? 'ອາຍຸເກັບຮັກສາສະເລ່ຍ / ກາຍກຳນົດ' : 'Avg Retention / Overdue'}
          </p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1 tabular-nums">
            {metrics.avgRetentionYears}y{' '}
            <span className={`text-sm font-semibold ${metrics.overdueCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-400'}`}>
              ({metrics.overdueCount} {language === 'lo' ? 'ກາຍກຳນົດ' : 'overdue'})
            </span>
          </p>
        </div>
      </div>

      {/* Charts */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-10 text-center">
          <BarChart3 className="w-8 h-8 text-gray-400 mx-auto mb-2" />
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {language === 'lo' ? 'ບໍ່ມີຂໍ້ມູນສຳລັບຊ່ວງທີ່ເລືອກ' : 'No records match the selected filters'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-4">
              {t.dashboard.monthlyTrend}
            </h3>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={monthlyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="total" name={t.dashboard.totalDocs} fill="#087C60" radius={[6, 6, 0, 0]} />
                <Bar dataKey="ai" name={t.dashboard.aiDrafted} fill="#0EA5E9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-6 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-4">
              {language === 'lo' ? 'ແຍກຕາມພະແນກ' : 'By Issuing Department'}
            </h3>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={deptData} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E5E7EB" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#087C60" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-12 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-4">
              {language === 'lo' ? 'ສັດສ່ວນຕາມສະຖານະເອກະສານ' : 'Status Distribution'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 items-center gap-4">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {statusData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 text-xs">
                {statusData.map((row, idx) => (
                  <div
                    key={row.name}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#F4F7F5] dark:bg-gray-800/70"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="font-medium text-gray-800 dark:text-gray-200">{row.name}</span>
                    </div>
                    <span className="font-bold tabular-nums">{row.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
