import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { AppShell } from './components/AppShell';
import { AuthGateView } from './components/AuthGateView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { db, handleFirestoreError, OperationType } from './lib/firebase';
import { AiStudioPage } from './pages/AiStudioPage';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentEditorPage } from './pages/DocumentEditorPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { RegistryPage } from './pages/RegistryPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { documentRepo } from './repositories/DocumentRepository';
import type { NotificationItem, OfficialDocument } from './types/document';

function AuthenticatedWorkspace() {
  const { user, profile, authReady } = useAuth();
  const [documents, setDocuments] = useState<OfficialDocument[]>([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const loadDocuments = useCallback(async () => {
    if (!user || !profile) return;
    setDocsLoading(true);
    try {
      const list = await documentRepo.listDocuments(user.uid, profile.role);
      setDocuments(list);
    } catch (err) {
      console.error('Failed to load documents:', err);
    } finally {
      setDocsLoading(false);
    }
  }, [user, profile]);

  useEffect(() => {
    if (authReady && user && profile) {
      void loadDocuments();
    }
  }, [authReady, user, profile, loadDocuments]);

  // Live bounded notification subscription gated on authReady & uid
  useEffect(() => {
    if (!authReady || !user) return;
    const notifQuery = query(
      collection(db, 'notifications'),
      where('recipientId', '==', user.uid),
      limit(20)
    );
    const unsubscribe = onSnapshot(
      notifQuery,
      (snapshot) => {
        const items = snapshot.docs.map((d) => d.data() as NotificationItem);
        items.sort((a, b) => {
          const getMs = (v: unknown) =>
            typeof v === 'object' && v !== null && 'toMillis' in v
              ? (v as { toMillis: () => number }).toMillis()
              : 0;
          return getMs(b.createdAt) - getMs(a.createdAt);
        });
        setNotifications(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'notifications');
      }
    );
    return unsubscribe;
  }, [authReady, user]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7F5] dark:bg-[#111827]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-4 border-[#087C60] border-t-transparent animate-spin" />
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
            LHSE Smart Document AI...
          </p>
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return <AuthGateView />;
  }

  return (
    <AppShell
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      notifications={notifications}
      onNotificationRead={(id) =>
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
      }
    >
      <Routes>
        <Route
          path="/"
          element={
            <DashboardPage
              documents={documents}
              loading={docsLoading}
              onRefresh={loadDocuments}
            />
          }
        />
        <Route
          path="/documents"
          element={
            <DocumentsPage
              documents={documents}
              loading={docsLoading}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
            />
          }
        />
        <Route
          path="/documents/new"
          element={<DocumentEditorPage onRefresh={loadDocuments} />}
        />
        <Route
          path="/documents/:id"
          element={<DocumentEditorPage onRefresh={loadDocuments} />}
        />
        <Route
          path="/ai-studio"
          element={<AiStudioPage onCreated={loadDocuments} />}
        />
        <Route
          path="/approvals"
          element={<ApprovalsPage documents={documents} />}
        />
        <Route
          path="/registry"
          element={<RegistryPage documents={documents} />}
        />
        <Route path="/templates" element={<TemplatesPage />} />
        <Route path="/profile" element={<ProfileSettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AuthenticatedWorkspace />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
