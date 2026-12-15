import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthProvider, useAuth } from './contexts/AuthContext.tsx';
import { ThemeProvider } from './contexts/ThemeContext.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import {
  AboutPage,
  ContactPage,
  FaqPage,
  FeaturesPage,
  LegalPage,
  PricingPage,
  PublicTemplatesPage,
} from './pages/PublicPages.tsx';
import { ForgotPasswordPage, LoginPage, SignupPage } from './pages/AuthPages.tsx';
import { DashboardPage, QuickCreatePage } from './pages/DashboardPage.tsx';
import { AiChatPage } from './pages/AiChatPage.tsx';
import { QuestionGeneratorPage } from './pages/QuestionGeneratorPage.tsx';
import { MyQuestionsPage, QuestionBankPage } from './pages/QuestionBankPage.tsx';
import { PresentationGeneratorPage } from './pages/PresentationGeneratorPage.tsx';
import { PresentationEditorPage } from './pages/PresentationEditorPage.tsx';
import { TemplateStudioPage } from './pages/TemplateStudioPage.tsx';
import {
  BillingPage,
  CreditsPage,
  DownloadsPage,
  HelpSupportPage,
  MyPresentationsPage,
  MyTemplatesPage,
  ProfileSettingsPage,
} from './pages/WorkspaceLibraryPages.tsx';
import { AdminSectionPage } from './pages/AdminPages.tsx';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAFAFB] dark:bg-slate-950 flex items-center justify-center text-sm text-slate-500">
        Verifying session...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, authReady } = useAuth();
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAFAFB] dark:bg-slate-950 flex items-center justify-center text-sm text-slate-500">
        Checking administrator permissions...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* PUBLIC ROUTES */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/features" element={<FeaturesPage />} />
              <Route path="/templates" element={<PublicTemplatesPage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/faq" element={<FaqPage />} />
              <Route path="/privacy" element={<LegalPage type="privacy" />} />
              <Route path="/terms" element={<LegalPage type="terms" />} />
              <Route path="/refund-policy" element={<LegalPage type="refund" />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />

              {/* PROTECTED USER WORKSPACE ROUTES */}
              <Route path="/dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
              <Route path="/create" element={<RequireAuth><QuickCreatePage /></RequireAuth>} />
              <Route path="/ai-chat" element={<RequireAuth><AiChatPage /></RequireAuth>} />
              <Route path="/question-generator" element={<RequireAuth><QuestionGeneratorPage /></RequireAuth>} />
              <Route path="/presentation-generator" element={<RequireAuth><PresentationGeneratorPage /></RequireAuth>} />
              <Route path="/my-presentations" element={<RequireAuth><MyPresentationsPage /></RequireAuth>} />
              <Route path="/my-questions" element={<RequireAuth><MyQuestionsPage /></RequireAuth>} />
              <Route path="/question-bank" element={<RequireAuth><QuestionBankPage /></RequireAuth>} />
              <Route path="/my-templates" element={<RequireAuth><MyTemplatesPage /></RequireAuth>} />
              <Route path="/template-studio" element={<RequireAuth><TemplateStudioPage /></RequireAuth>} />
              <Route path="/editor/:id" element={<RequireAuth><PresentationEditorPage /></RequireAuth>} />
              <Route path="/downloads" element={<RequireAuth><DownloadsPage /></RequireAuth>} />
              <Route path="/billing" element={<RequireAuth><BillingPage /></RequireAuth>} />
              <Route path="/credits" element={<RequireAuth><CreditsPage /></RequireAuth>} />
              <Route path="/profile" element={<RequireAuth><ProfileSettingsPage mode="profile" /></RequireAuth>} />
              <Route path="/settings" element={<RequireAuth><ProfileSettingsPage mode="settings" /></RequireAuth>} />
              <Route path="/help" element={<RequireAuth><HelpSupportPage /></RequireAuth>} />

              {/* PROTECTED ADMIN CONTROL CENTER ROUTES */}
              <Route path="/admin" element={<RequireAdmin><AdminSectionPage section="overview" /></RequireAdmin>} />
              <Route path="/admin/users" element={<RequireAdmin><AdminSectionPage section="users" /></RequireAdmin>} />
              <Route path="/admin/analytics" element={<RequireAdmin><AdminSectionPage section="analytics" /></RequireAdmin>} />
              <Route path="/admin/templates" element={<RequireAdmin><AdminSectionPage section="templates" /></RequireAdmin>} />
              <Route path="/admin/books" element={<RequireAdmin><AdminSectionPage section="books" /></RequireAdmin>} />
              <Route path="/admin/questions" element={<RequireAdmin><AdminSectionPage section="questions" /></RequireAdmin>} />
              <Route path="/admin/subscriptions" element={<RequireAdmin><AdminSectionPage section="subscriptions" /></RequireAdmin>} />
              <Route path="/admin/payments" element={<RequireAdmin><AdminSectionPage section="payments" /></RequireAdmin>} />
              <Route path="/admin/credits" element={<RequireAdmin><AdminSectionPage section="credits" /></RequireAdmin>} />
              <Route path="/admin/ai-usage" element={<RequireAdmin><AdminSectionPage section="ai-usage" /></RequireAdmin>} />
              <Route path="/admin/failed-jobs" element={<RequireAdmin><AdminSectionPage section="failed-jobs" /></RequireAdmin>} />
              <Route path="/admin/storage" element={<RequireAdmin><AdminSectionPage section="storage" /></RequireAdmin>} />
              <Route path="/admin/announcements" element={<RequireAdmin><AdminSectionPage section="announcements" /></RequireAdmin>} />
              <Route path="/admin/coupons" element={<RequireAdmin><AdminSectionPage section="coupons" /></RequireAdmin>} />
              <Route path="/admin/settings" element={<RequireAdmin><AdminSectionPage section="settings" /></RequireAdmin>} />
              <Route path="/admin/support" element={<RequireAdmin><AdminSectionPage section="support" /></RequireAdmin>} />
              <Route path="/admin/audit-logs" element={<RequireAdmin><AdminSectionPage section="audit-logs" /></RequireAdmin>} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
