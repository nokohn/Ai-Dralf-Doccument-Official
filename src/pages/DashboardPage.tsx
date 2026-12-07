import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Database,
  FileText,
  Plus,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { formatDateVientiane } from '../i18n/translations';
import type { OfficialDocument } from '../types/document';
import { seedSampleLhseWorkspace } from '../utils/seedData';
import { showErrorAlert, showSuccessToast } from '../utils/swal';

interface DashboardPageProps {
  documents: OfficialDocument[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

export function DashboardPage({ documents, loading, onRefresh }: DashboardPageProps) {
  const { profile } = useAuth();
  const { language, t } = useTheme();
  const navigate = useNavigate();
  const [seeding, setSeeding] = useState(false);

  const stats = useMemo(() => {
    const total = documents.length;
    const pending = documents.filter(
      (d) =>
        d.status === 'submitted' ||
        d.status === 'pending_review' ||
        d.status === 'pending_approval' ||
        d.status === 'pending_signature'
    ).length;
    const registered = documents.filter(
      (d) =>
        d.status === 'approved' ||
        d.status === 'signed' ||
        d.status === 'registered' ||
        d.status === 'issued' ||
        d.status === 'archived'
    ).length;
    const aiDrafted = documents.filter((d) => d.aiAssisted).length;
    return { total, pending, registered, aiDrafted };
  }, [documents]);

  const typeChartData = useMemo(() => {
    const counts = new Map<string, number>();
    documents.forEach((docItem) => {
      counts.set(docItem.docType, (counts.get(docItem.docType) || 0) + 1);
    });
    if (counts.size === 0) {
      return [
        { name: t.docTypes.official_letter, count: 0 },
        { name: t.docTypes.proposal, count: 0 },
        { name: t.docTypes.memo, count: 0 },
        { name: t.docTypes.decision, count: 0 },
      ];
    }
    return Array.from(counts.entries())
      .map(([key, count]) => ({
        name: t.docTypes[key as keyof typeof t.docTypes] || key,
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [documents, t]);

  const handleSeedDemo = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      await seedSampleLhseWorkspace(profile);
      await onRefresh();
      await showSuccessToast(
        language === 'lo' ? 'ໂຫຼດຂໍ້ມູນຕົວຢ່າງສຳເລັດ' : 'Sample LHSE documents loaded'
      );
    } catch (error) {
      await showErrorAlert(
        language === 'lo' ? 'ເກີດຂໍ້ຜິດພາດ' : 'Seeding Failed',
        error instanceof Error ? error.message : 'Unable to seed sample data.'
      );
    } finally {
      setSeeding(false);
    }
  };

  const kpis = [
    { label: t.dashboard.totalDocs, value: stats.total, icon: FileText },
    { label: t.dashboard.pendingApproval, value: stats.pending, icon: Clock },
    { label: t.dashboard.registeredDocs, value: stats.registered, icon: CheckCircle2 },
    { label: t.dashboard.aiDrafted, value: stats.aiDrafted, icon: Sparkles },
  ];

  return (
    <div className="space-y-6">
      {/* Compact Hero Action Header */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--accent-primary)] dark:text-emerald-400">
            {t.orgFull}
          </p>
          <h2 className="text-xl md:text-2xl font-bold text-gray-900 dark:text-white mt-1 text-balance">
            {t.dashboard.welcome}
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
            {profile?.displayName} · {profile?.department}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/ai-studio')}
            style={{ backgroundColor: 'var(--accent-primary)' }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>{t.actions.aiDraft}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/documents/new')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.actions.newDoc}</span>
          </button>
        </div>
      </div>

      {/* 4-Column Compact KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4 md:p-5 flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  {kpi.label}
                </p>
                <p className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white mt-1.5 tabular-nums">
                  {loading ? '—' : kpi.value}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[var(--accent-light)] dark:bg-emerald-950/50 text-[var(--accent-primary)] dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Empty State or Data Grid */}
      {!loading && documents.length === 0 ? (
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-8 md:p-12 text-center">
          <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-[var(--accent-light)] dark:bg-emerald-950/50 text-[var(--accent-primary)] flex items-center justify-center">
            <Database className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">
            {t.dashboard.noDocs}
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto mt-1.5 mb-6">
            {t.dashboard.noDocsHint}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/ai-studio')}
              style={{ backgroundColor: 'var(--accent-primary)' }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white"
            >
              <Sparkles className="w-4 h-4" />
              <span>{t.actions.aiDraft}</span>
            </button>
            <button
              type="button"
              onClick={handleSeedDemo}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
            >
              <Database className="w-4 h-4" />
              <span>{seeding ? '...' : t.actions.seedDemo}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Recent Documents List */}
          <div className="lg:col-span-7 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                {t.dashboard.recentDocs}
              </h3>
              <button
                type="button"
                onClick={() => navigate('/documents')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] dark:text-emerald-400 hover:underline"
              >
                <span>{t.actions.all}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 rounded-xl bg-gray-100 dark:bg-gray-800 animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {documents.slice(0, 6).map((docItem) => (
                  <button
                    key={docItem.id}
                    type="button"
                    onClick={() => navigate(`/documents/${docItem.id}`)}
                    className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-gray-50/80 dark:hover:bg-gray-800/40 px-2 rounded-xl transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                        {docItem.title}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                        <span className="font-tabular">{docItem.registryCode || docItem.docNumber}</span>
                        <span className="mx-1.5">·</span>
                        <span>{t.docTypes[docItem.docType] || docItem.docType}</span>
                        <span className="mx-1.5">·</span>
                        <span className="tabular-nums">{formatDateVientiane(docItem.updatedAt)}</span>
                      </p>
                    </div>
                    <span
                      className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                        docItem.status === 'approved' ||
                        docItem.status === 'signed' ||
                        docItem.status === 'registered' ||
                        docItem.status === 'issued'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : docItem.status === 'rejected' || docItem.status === 'revoked'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {t.statuses[docItem.status]}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Analytics Bar Chart */}
          <div className="lg:col-span-5 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                {t.dashboard.byType}
              </h3>
              <button
                type="button"
                onClick={() => navigate('/reports')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] dark:text-emerald-400 hover:underline"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>{t.nav.reports}</span>
              </button>
            </div>
            <div className="flex-1 min-h-[240px]">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={typeChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#6B7280' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#6B7280' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E5E7EB',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#087C60" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
