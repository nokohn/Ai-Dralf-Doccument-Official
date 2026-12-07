import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Archive,
  Ban,
  CheckCircle2,
  FileCheck2,
  FilePenLine,
  FilePlus2,
  Hash,
  History,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { DocumentAuditLog, DocumentStatus } from '../types/document';

interface DocumentHistoryProps {
  documentId: string;
  maxHeightClassName?: string;
}

type HistoryFilter = 'all' | 'edits' | 'approvals';

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'string' || typeof ts === 'number') {
    const ms = new Date(ts).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  return 0;
}

function formatDateTimeVientiane(ts: unknown): string {
  const ms = toMillis(ts);
  if (!ms) return '--/--/---- --:--';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Vientiane',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ms));
}

function isEditAction(action: string): boolean {
  return (
    action === 'DOCUMENT_CREATED' ||
    action === 'AI_DRAFT_CREATED' ||
    action === 'EDIT_CONTENT' ||
    action === 'AI_REFINE'
  );
}

export function DocumentHistory({
  documentId,
  maxHeightClassName = 'max-h-[520px] overflow-y-auto pr-1',
}: DocumentHistoryProps) {
  const { user, authReady } = useAuth();
  const { language, t } = useTheme();
  const [logs, setLogs] = useState<DocumentAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<HistoryFilter>('all');

  useEffect(() => {
    if (!authReady || !user || !documentId) return;
    setLoading(true);
    const path = `documents/${documentId}/auditLogs`;
    const logsQuery = query(
      collection(db, 'documents', documentId, 'auditLogs'),
      where('documentId', '==', documentId),
      limit(60)
    );

    const unsubscribe = onSnapshot(
      logsQuery,
      (snapshot) => {
        const items = snapshot.docs
          .map((d) => d.data() as DocumentAuditLog)
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setLogs(items);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [authReady, user, documentId]);

  const filteredLogs = useMemo(() => {
    if (filter === 'all') return logs;
    if (filter === 'edits') return logs.filter((l) => isEditAction(l.action));
    return logs.filter((l) => !isEditAction(l.action));
  }, [logs, filter]);

  const getEventMeta = (action: string) => {
    switch (action) {
      case 'AI_DRAFT_CREATED':
        return {
          icon: Sparkles,
          tone: 'bg-emerald-50 text-[#087C60] dark:bg-emerald-950/60 dark:text-emerald-300',
          labelLo: 'ສ້າງສະບັບຮ່າງດ້ວຍ AI',
          labelEn: 'Created AI Draft',
        };
      case 'DOCUMENT_CREATED':
        return {
          icon: FilePlus2,
          tone: 'bg-emerald-50 text-[#087C60] dark:bg-emerald-950/60 dark:text-emerald-300',
          labelLo: 'ສ້າງເອກະສານໃໝ່',
          labelEn: 'Document Created',
        };
      case 'EDIT_CONTENT':
        return {
          icon: FilePenLine,
          tone: 'bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-200',
          labelLo: 'ແກ້ໄຂເນື້ອໃນ',
          labelEn: 'Content Edited',
        };
      case 'AI_REFINE':
        return {
          icon: Sparkles,
          tone: 'bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-200',
          labelLo: 'ປັບປຸງເນື້ອໃນດ້ວຍ AI',
          labelEn: 'AI Content Refinement',
        };
      case 'SUBMIT_DOCUMENT':
      case 'SUBMIT_REVIEW':
      case 'RESUBMIT_REVIEW':
      case 'START_REVIEW':
        return {
          icon: Send,
          tone: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
          labelLo: 'ສົ່ງກວດສອບ',
          labelEn: 'Submitted for Review',
        };
      case 'FORWARD_APPROVAL':
        return {
          icon: Send,
          tone: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
          labelLo: 'ສົ່ງຂໍອະນຸມັດຜູ້ບໍລິຫານ',
          labelEn: 'Forwarded for Approval',
        };
      case 'RETURN_REVISION':
        return {
          icon: RotateCcw,
          tone: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
          labelLo: 'ສົ່ງກັບແກ້ໄຂ',
          labelEn: 'Returned for Revision',
        };
      case 'REJECT_DOCUMENT':
        return {
          icon: Ban,
          tone: 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300',
          labelLo: 'ປະຕິເສດເອກະສານ',
          labelEn: 'Document Rejected',
        };
      case 'APPROVE_DOCUMENT':
      case 'ROUTE_SIGNATURE':
      case 'REQUEST_SIGNATURE':
        return {
          icon: CheckCircle2,
          tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
          labelLo: 'ອະນຸມັດເອກະສານ',
          labelEn: 'Document Approved',
        };
      case 'SIGN_INTEGRITY_PROOF':
      case 'APPROVE_AND_SIGN':
        return {
          icon: ShieldCheck,
          tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
          labelLo: 'ຢັ້ງຢືນລາຍເຊັນ HMAC ແລ້ວ',
          labelEn: 'HMAC Integrity Proof Signed',
        };
      case 'ASSIGN_REGISTRY':
        return {
          icon: Hash,
          tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
          labelLo: 'ລົງທະບຽນເລກທີທາງການ',
          labelEn: 'Assigned Official Registry',
        };
      case 'ISSUE_DOCUMENT':
        return {
          icon: FileCheck2,
          tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
          labelLo: 'ອອກເອກະສານທາງການ & QR',
          labelEn: 'Document Officially Issued',
        };
      case 'ARCHIVE_RECORD':
        return {
          icon: Archive,
          tone: 'bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-300',
          labelLo: 'ເກັບມ້ຽນສຳເນົາຖາວອນ',
          labelEn: 'Archived Record',
        };
      case 'REVOKE_DOCUMENT':
        return {
          icon: Ban,
          tone: 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300',
          labelLo: 'ຍົກເລີກເອກະສານ',
          labelEn: 'Document Revoked',
        };
      default:
        return {
          icon: CheckCircle2,
          tone: 'bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-300',
          labelLo: action,
          labelEn: action,
        };
    }
  };

  const formatStatus = (status: string) => {
    if (!status) return '';
    return t.statuses[status as DocumentStatus] || status;
  };

  return (
    <section
      aria-label={language === 'lo' ? 'ປະຫວັດເອກະສານ' : 'Document History'}
      className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <History className="w-4 h-4 text-[var(--accent-primary)]" />
          <span>{language === 'lo' ? 'ປະຫວັດ ແລະ ໄທມ໌ໄລນ໌ເອກະສານ' : 'Document History'}</span>
        </h3>
        <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
          {filteredLogs.length}
        </span>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F4F7F5] dark:bg-gray-800/80">
        {(
          [
            { id: 'all', label: language === 'lo' ? 'ທັງໝົດ' : 'All' },
            { id: 'edits', label: language === 'lo' ? 'ການແກ້ໄຂ' : 'Edits' },
            { id: 'approvals', label: language === 'lo' ? 'ສະຖານະ & ອະນຸມັດ' : 'Approvals' },
          ] as { id: HistoryFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              filter === tab.id
                ? 'bg-white dark:bg-[#1F2937] text-gray-900 dark:text-white shadow-xs'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 rounded-xl bg-gray-100 dark:bg-gray-800 animate-pulse" />
          ))}
        </div>
      ) : filteredLogs.length === 0 ? (
        <p className="text-xs text-gray-500 dark:text-gray-400 py-4 text-center">
          {language === 'lo'
            ? 'ຍັງບໍ່ມີບັນທຶກເຫດການໃນໝວດນີ້'
            : 'No recorded history events in this filter yet.'}
        </p>
      ) : (
        <ol className={`relative space-y-4 ${maxHeightClassName}`}>
          {filteredLogs.map((log, index) => {
            const meta = getEventMeta(log.action);
            const Icon = meta.icon;
            const hasStatusChange = Boolean(log.toStatus) && log.fromStatus !== log.toStatus;
            const isLast = index === filteredLogs.length - 1;

            return (
              <li key={log.id} className="relative flex gap-3">
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className="absolute left-4 top-8 -bottom-4 w-px bg-gray-200 dark:bg-gray-700"
                  />
                )}

                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border border-gray-200/70 dark:border-gray-700/70 ${meta.tone}`}
                >
                  <Icon className="w-4 h-4" />
                </div>

                <div className="min-w-0 flex-1 pb-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <p className="text-xs font-semibold text-gray-900 dark:text-white">
                      {language === 'lo' ? meta.labelLo : meta.labelEn}
                    </p>
                    <time className="text-[11px] text-gray-400 dark:text-gray-500 tabular-nums whitespace-nowrap">
                      {formatDateTimeVientiane(log.createdAt)}
                    </time>
                  </div>

                  <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                    {log.actorName}
                    {hasStatusChange && (
                      <>
                        <span className="mx-1.5 text-gray-400">·</span>
                        <span className="font-medium text-gray-700 dark:text-gray-200">
                          {log.fromStatus
                            ? `${formatStatus(log.fromStatus)} → ${formatStatus(log.toStatus)}`
                            : formatStatus(log.toStatus)}
                        </span>
                      </>
                    )}
                  </p>

                  {log.comment && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed break-words">
                      {log.comment}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
