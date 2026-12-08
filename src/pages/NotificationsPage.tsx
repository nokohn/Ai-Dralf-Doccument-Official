import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Clock, ExternalLink } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { formatDateVientiane } from '../i18n/translations';
import { markAllNotificationsRead, markNotificationRead } from '../repositories/DocumentRepository';
import type { NotificationItem } from '../types/document';
import { showSuccessToast } from '../utils/swal';

interface NotificationsPageProps {
  notifications: NotificationItem[];
  onNotificationRead: (id: string) => void;
  onAllRead: () => void;
}

export function NotificationsPage({
  notifications,
  onNotificationRead,
  onAllRead,
}: NotificationsPageProps) {
  const { language, t } = useTheme();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<'all' | 'unread' | 'deadlines'>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const deadlineCount = useMemo(
    () => notifications.filter((n) => n.type === 'deadline_reminder').length,
    [notifications]
  );

  const visibleList = useMemo(() => {
    if (filter === 'unread') return notifications.filter((n) => !n.read);
    if (filter === 'deadlines') return notifications.filter((n) => n.type === 'deadline_reminder');
    return notifications;
  }, [notifications, filter]);

  const handleOpenItem = async (item: NotificationItem) => {
    if (!item.read) {
      if (!item.id.startsWith('deadline_')) {
        await markNotificationRead(item.id);
      }
      onNotificationRead(item.id);
    }
    navigate(`/documents/${item.documentId}`);
  };

  const handleMarkAll = async () => {
    if (unreadCount === 0) return;
    setMarkingAll(true);
    try {
      const firestoreUnread = notifications.filter((n) => !n.read && !n.id.startsWith('deadline_'));
      if (firestoreUnread.length > 0) {
        await markAllNotificationsRead(firestoreUnread);
      }
      onAllRead();
      await showSuccessToast(
        language === 'lo' ? 'ໝາຍວ່າອ່ານແລ້ວທັງໝົດ' : 'All notifications marked as read'
      );
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.nav.notifications}</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 tabular-nums">
            {language === 'lo'
              ? `ຍັງບໍ່ໄດ້ອ່ານ ${unreadCount} ລາຍການ · ທັງໝົດ ${notifications.length} ລາຍການ`
              : `${unreadCount} unread · ${notifications.length} total alerts`}
          </p>
        </div>

        <button
          type="button"
          onClick={handleMarkAll}
          disabled={unreadCount === 0 || markingAll}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1F2937] text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50 whitespace-nowrap"
        >
          <CheckCheck className="w-4 h-4 text-[var(--accent-primary)]" />
          <span>{t.actions.markAllRead}</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-2 inline-flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
            filter === 'all'
              ? 'bg-[var(--accent-primary)] text-white'
              : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
          }`}
        >
          {t.actions.all} ({notifications.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('unread')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
            filter === 'unread'
              ? 'bg-[var(--accent-primary)] text-white'
              : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
          }`}
        >
          {language === 'lo' ? 'ຍັງບໍ່ອ່ານ' : 'Unread'} ({unreadCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter('deadlines')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
            filter === 'deadlines'
              ? 'bg-[var(--accent-primary)] text-white'
              : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
          }`}
        >
          {language === 'lo' ? 'ກຳນົດເວລາ' : 'Deadlines'} ({deadlineCount})
        </button>
      </div>

      {visibleList.length === 0 ? (
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-10 text-center">
          <Bell className="w-8 h-8 text-gray-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
            {language === 'lo' ? 'ບໍ່ມີການແຈ້ງເຕືອນໃນໝວດນີ້' : 'No notifications in this view'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleList.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleOpenItem(item)}
              className={`w-full text-left rounded-2xl p-4 border transition-colors flex items-start justify-between gap-4 ${
                item.read
                  ? 'bg-white dark:bg-[#1F2937] border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-300'
                  : 'bg-[var(--accent-light)]/50 dark:bg-emerald-950/30 border-[var(--accent-primary)]/40 text-gray-900 dark:text-white'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-semibold uppercase tracking-wide text-[var(--accent-primary)] dark:text-emerald-400">
                    {item.type.replace(/_/g, ' ')}
                  </span>
                  <span className="text-gray-400">·</span>
                  <span className="inline-flex items-center gap-1 text-gray-500 dark:text-gray-400 tabular-nums">
                    <Clock className="w-3 h-3" />
                    {formatDateVientiane(item.createdAt)}
                  </span>
                  {!item.read && (
                    <span className="px-1.5 py-0.5 rounded bg-[var(--accent-primary)] text-white text-[10px] font-semibold">
                      NEW
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold truncate">{item.docTitle}</p>
                <p className="text-xs opacity-90 leading-relaxed">
                  {language === 'lo' ? item.messageLo : item.messageEn}
                </p>
              </div>
              <ExternalLink className="w-4 h-4 text-gray-400 shrink-0 mt-1" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
