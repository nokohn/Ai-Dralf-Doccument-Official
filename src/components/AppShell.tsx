import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Archive,
  BarChart3,
  Bell,
  BookTemplate,
  CheckCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileText,
  Globe,
  Hash,
  Home,
  LogOut,
  Menu,
  Moon,
  Plus,
  QrCode,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { markAllNotificationsRead, markNotificationRead } from '../repositories/DocumentRepository';
import type { NotificationItem } from '../types/document';

interface AppShellProps {
  children: React.ReactNode;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notifications: NotificationItem[];
  onNotificationRead: (id: string) => void;
  onAllNotificationsRead: () => void;
}

export function AppShell({
  children,
  searchQuery,
  onSearchChange,
  notifications,
  onNotificationRead,
  onAllNotificationsRead,
}: AppShellProps) {
  const { profile, signOut } = useAuth();
  const { language, setLanguage, themeMode, toggleThemeMode, t } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const unreadCount = notifications.filter((n) => !n.read).length;

  const desktopNav = [
    { to: '/', label: t.nav.home, icon: Home, end: true },
    { to: '/documents', label: t.nav.documents, icon: FileText },
    { to: '/ai-studio', label: t.nav.ai, icon: Sparkles },
    { to: '/approvals', label: t.nav.approvals, icon: CheckSquare },
    { to: '/registry', label: t.nav.registry, icon: Hash },
    { to: '/templates', label: t.nav.templates, icon: BookTemplate },
    { to: '/archive', label: t.nav.archive, icon: Archive },
    { to: '/reports', label: t.nav.reports, icon: BarChart3 },
    { to: '/notifications', label: t.nav.notifications, icon: Bell, badge: unreadCount },
    ...(profile?.role === 'admin'
      ? [{ to: '/admin', label: t.nav.admin, icon: Shield }]
      : []),
    { to: '/profile', label: t.nav.profile, icon: Settings },
  ];

  // Mobile Bottom Navigation: Home | Documents | AI | Approvals | Profile
  const mobileBottomNav = [
    { to: '/', label: t.nav.home, icon: Home, end: true },
    { to: '/documents', label: t.nav.documents, icon: FileText },
    { to: '/ai-studio', label: 'AI', icon: Sparkles },
    { to: '/approvals', label: t.nav.approvals, icon: CheckSquare },
    { to: '/profile', label: t.nav.profile, icon: UserIcon },
  ];

  const getBreadcrumb = () => {
    const path = location.pathname;
    if (path === '/') return t.nav.home;
    if (path.startsWith('/documents/new')) return `${t.nav.documents} / ${t.actions.newDoc}`;
    if (path.startsWith('/documents/')) return `${t.nav.documents} / Editor`;
    if (path.startsWith('/documents')) return t.nav.documents;
    if (path.startsWith('/ai-studio')) return t.nav.ai;
    if (path.startsWith('/approvals')) return t.nav.approvals;
    if (path.startsWith('/registry')) return t.nav.registry;
    if (path.startsWith('/templates')) return t.nav.templates;
    if (path.startsWith('/archive')) return t.nav.archive;
    if (path.startsWith('/reports')) return t.nav.reports;
    if (path.startsWith('/notifications')) return t.nav.notifications;
    if (path.startsWith('/admin')) return t.nav.admin;
    if (path.startsWith('/profile')) return t.nav.profile;
    return t.appName;
  };

  const handleNotificationClick = async (item: NotificationItem) => {
    if (!item.read) {
      if (!item.id.startsWith('deadline_')) {
        await markNotificationRead(item.id);
      }
      onNotificationRead(item.id);
    }
    setNotifOpen(false);
    navigate(`/documents/${item.documentId}`);
  };

  const handleMarkAllRead = async () => {
    const firestoreUnread = notifications.filter((n) => !n.read && !n.id.startsWith('deadline_'));
    if (firestoreUnread.length > 0) {
      await markAllNotificationsRead(firestoreUnread);
    }
    onAllNotificationsRead();
  };

  return (
    <div className="min-h-screen flex bg-[#F4F7F5] dark:bg-[#111827] text-[#1F2937] dark:text-slate-100">
      {/* Desktop Left Sidebar */}
      <aside
        className={`no-print hidden md:flex flex-col shrink-0 bg-white dark:bg-[#1F2937] border-r border-gray-200 dark:border-gray-800 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[250px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-gray-100 dark:border-gray-800">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
            <img
              src="/src/assets/images/lhse_emblem_logo_1796628505667.jpg"
              alt="LHSE Emblem"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-cover border border-gray-200 dark:border-gray-700 shrink-0"
            />
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm font-bold tracking-tight text-gray-900 dark:text-white truncate">
                  LHSE Smart Doc
                </p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                  V3.0 · Lao PDR
                </p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={() => navigate('/documents/new')}
            style={{ backgroundColor: 'var(--accent-primary)' }}
            className={`w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-white text-sm font-medium shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap ${
              collapsed ? 'px-0' : ''
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="truncate">{t.actions.newDoc}</span>}
          </button>
        </div>

        <nav className="flex-1 px-2.5 py-2 space-y-1 overflow-y-auto">
          {desktopNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[var(--accent-light)] text-[var(--accent-primary)] dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800/70'
                  } ${collapsed ? 'justify-center px-0' : ''}`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.badge && item.badge > 0 ? (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </NavLink>
            );
          })}
        </nav>

        {!collapsed && profile && (
          <div className="p-3 border-t border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-2.5 px-2 py-1.5">
              <img
                src={profile.photoUrl || '/src/assets/images/avatar_officer_1796628508784.jpg'}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-gray-200 dark:border-gray-700 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-gray-900 dark:text-gray-100 truncate">
                  {profile.displayName}
                </p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate capitalize">
                  {profile.role} · {profile.department}
                </p>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop Fixed Top Navigation */}
        <header className="no-print hidden md:flex items-center justify-between gap-4 h-16 px-6 bg-white dark:bg-[#1F2937] border-b border-gray-200 dark:border-gray-800 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-medium text-gray-400 dark:text-gray-500 whitespace-nowrap">
              LHSE
            </span>
            <span className="text-gray-300 dark:text-gray-600">/</span>
            <h1 className="text-sm font-semibold text-gray-900 dark:text-white truncate">
              {getBreadcrumb()}
            </h1>
          </div>

          <div className="flex-1 max-w-md mx-4">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={t.actions.searchPlaceholder}
                className="w-full pl-9 pr-3 py-1.5 text-sm rounded-xl bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(language === 'lo' ? 'en' : 'lo')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{language === 'lo' ? 'ລາວ / EN' : 'EN / ລາວ'}</span>
            </button>

            <button
              type="button"
              onClick={toggleThemeMode}
              aria-label="Toggle Light or Dark mode"
              className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              {themeMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setUserMenuOpen(false);
                }}
                aria-label="Notifications"
                className="relative p-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-2xl shadow-lg p-3 z-50 space-y-2">
                  <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-gray-800">
                    <span className="text-xs font-semibold text-gray-900 dark:text-white">
                      {t.nav.notifications} ({unreadCount})
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>{t.actions.markAllRead}</span>
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-gray-500 dark:text-gray-400 py-4 text-center">
                      {language === 'lo' ? 'ບໍ່ມີການແຈ້ງເຕືອນໃໝ່' : 'No workflow notifications yet'}
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                      {notifications.slice(0, 8).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNotificationClick(item)}
                          className={`w-full text-left p-2.5 rounded-xl text-xs transition-colors ${
                            item.read
                              ? 'text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
                              : 'bg-[var(--accent-light)]/60 dark:bg-emerald-950/40 text-gray-900 dark:text-gray-100 font-medium'
                          }`}
                        >
                          <p className="truncate">{item.docTitle}</p>
                          <p className="text-[11px] opacity-80 mt-0.5 line-clamp-2">
                            {language === 'lo' ? item.messageLo : item.messageEn}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      navigate('/notifications');
                    }}
                    className="w-full py-1.5 rounded-xl text-xs font-semibold text-center text-[var(--accent-primary)] hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    {language === 'lo' ? 'ເບິ່ງການແຈ້ງເຕືອນທັງໝົດ' : 'View All Notifications'}
                  </button>
                </div>
              )}
            </div>

            {/* User Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                <img
                  src={profile?.photoUrl || '/src/assets/images/avatar_officer_1796628508784.jpg'}
                  alt={profile?.displayName || 'User'}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-lg object-cover"
                />
                <span className="text-xs font-medium text-gray-800 dark:text-gray-100 max-w-[120px] truncate">
                  {profile?.displayName}
                </span>
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-2xl shadow-lg p-2 z-50">
                  <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-800 mb-1">
                    <p className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                      {profile?.displayName}
                    </p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                      {profile?.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/profile');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>{t.nav.profile}</span>
                  </button>
                  <button
                    type="button"
                    onClick={signOut}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t.actions.signOut}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Mobile Emerald Top Header (Easy Parking inspired, 56px height) */}
        <header
          style={{ backgroundColor: 'var(--accent-primary)' }}
          className="no-print md:hidden sticky top-0 z-30 h-14 px-3 flex items-center justify-between text-white shadow-sm"
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-white/15 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Link to="/" className="flex items-center gap-2 min-w-0">
              <img
                src="/src/assets/images/lhse_emblem_logo_1796628505667.jpg"
                alt="LHSE"
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-lg object-cover bg-white shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold leading-tight truncate">{t.appName}</p>
                <p className="text-[10px] text-white/80 leading-tight truncate">{getBreadcrumb()}</p>
              </div>
            </Link>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              aria-label="Notifications"
              className="relative min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl hover:bg-white/15"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-red-600 text-[9px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setLanguage(language === 'lo' ? 'en' : 'lo')}
              aria-label="Switch language"
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-[11px] font-semibold hover:bg-white/15"
            >
              {language === 'lo' ? 'EN' : 'ລາວ'}
            </button>
            <button
              type="button"
              onClick={toggleThemeMode}
              aria-label="Toggle theme"
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl hover:bg-white/15"
            >
              {themeMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 md:p-6 pb-24 md:pb-8 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Slide-Over Drawer for Additional Enterprise Modules */}
      {mobileMenuOpen && (
        <div className="no-print md:hidden fixed inset-0 z-50 bg-black/50 flex">
          <div className="w-72 max-w-[85vw] bg-white dark:bg-[#1F2937] h-full p-4 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
                <span className="text-sm font-bold text-gray-900 dark:text-white">
                  LHSE Smart Doc V3.0
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg text-gray-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-1">
                {desktopNav.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium ${
                          isActive
                            ? 'bg-[var(--accent-light)] text-[var(--accent-primary)] dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'text-gray-700 dark:text-gray-200'
                        }`
                      }
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {item.badge && item.badge > 0 ? (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white">
                          {item.badge}
                        </span>
                      ) : null}
                    </NavLink>
                  );
                })}
                <NavLink
                  to="/verify"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-gray-700 dark:text-gray-200"
                >
                  <QrCode className="w-4 h-4" />
                  <span>{language === 'lo' ? 'ກວດສອບ QR ສາທາລະນະ' : 'Verify QR Token'}</span>
                </NavLink>
              </div>
            </div>

            <button
              type="button"
              onClick={signOut}
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-red-600 border border-red-200 dark:border-red-900/40"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.actions.signOut}</span>
            </button>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Mobile Floating Create Document Button */}
      {!location.pathname.startsWith('/documents/') && (
        <button
          type="button"
          onClick={() => navigate('/documents/new')}
          aria-label={t.actions.newDoc}
          style={{ backgroundColor: 'var(--accent-primary)' }}
          className="no-print md:hidden fixed right-4 bottom-20 z-40 w-12 h-12 rounded-2xl text-white shadow-lg flex items-center justify-center active:scale-95 transition-transform"
        >
          <Plus className="w-6 h-6" />
        </button>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-[#1F2937]/95 backdrop-blur-md border-t border-gray-200 dark:border-gray-800 grid grid-cols-5 items-center">
        {mobileBottomNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  isActive
                    ? 'text-[var(--accent-primary)] dark:text-emerald-400'
                    : 'text-gray-500 dark:text-gray-400'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[64px]">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
