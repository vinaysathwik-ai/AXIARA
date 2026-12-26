import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "./ThemeContext";
import { AuthProvider } from "./AuthContext";
import { ProtectedRoute } from "../components/ProtectedRoute";
import { AppLayout } from "../components/AppLayout";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { LoginPage, RegisterPage } from "../features/auth/AuthPages";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { LibraryPage } from "../features/library/LibraryPage";
import { DocumentDetailPage } from "../features/documents/DocumentDetailPage";
import { OutlineEditorPage } from "../features/documents/OutlineEditorPage";
import {
  DocumentLearnEntryPage,
  LearningWorkspacePage,
} from "../features/workspace/LearningWorkspacePage";
import { RevisionsPage } from "../features/revisions/RevisionsPage";
import { RevisionDetailPage } from "../features/revisions/RevisionDetailPage";
import { CalendarPage } from "../features/calendar/CalendarPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />

                <Route element={<ProtectedRoute />}>
                  <Route element={<AppLayout />}>
                    <Route index element={<DashboardPage />} />
                    <Route path="/library" element={<LibraryPage />} />
                    <Route path="/documents/:documentId" element={<DocumentDetailPage />} />
                    <Route path="/documents/:documentId/outline" element={<OutlineEditorPage />} />
                    <Route path="/documents/:documentId/learn" element={<DocumentLearnEntryPage />} />
                    <Route path="/documents/:documentId/learn/:topicId" element={<LearningWorkspacePage />} />
                    <Route path="/revisions" element={<RevisionsPage />} />
                    <Route path="/revisions/:revisionId" element={<RevisionDetailPage />} />
                    <Route path="/calendar" element={<CalendarPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                  </Route>
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
