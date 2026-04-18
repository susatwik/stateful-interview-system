import { Suspense, lazy } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import ErrorBoundary from "@/components/ErrorBoundary";
import DashboardLayout from "./components/dashboard/DashboardLayout";

const Landing = lazy(() => import("./pages/Landing"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const DashboardHome = lazy(() => import("./pages/dashboard/DashboardHome"));
const UploadPage = lazy(() => import("./pages/dashboard/UploadPage"));
const AnalysisPage = lazy(() => import("./pages/dashboard/AnalysisPage"));
const OptimizePage = lazy(() => import("./pages/dashboard/OptimizePage"));
const ResumePreviewPage = lazy(() => import("./pages/dashboard/ResumePreviewPage"));
const InterviewPrepPage = lazy(() => import("./pages/dashboard/InterviewPrepPage"));
const MockInterviewPage = lazy(() => import("./pages/dashboard/MockInterviewPage"));
const FeedbackPage = lazy(() => import("./pages/dashboard/FeedbackPage"));
const ProgressPage = lazy(() => import("./pages/dashboard/ProgressPage"));
const ProfilePage = lazy(() => import("./pages/dashboard/ProfilePage"));
const InterviewHistoryPage = lazy(() => import("./pages/dashboard/InterviewHistoryPage"));
const InterviewReplayPage = lazy(() => import("./pages/dashboard/InterviewReplayPage"));
const AdminMetricsPage = lazy(() => import("./pages/dashboard/AdminMetricsPage"));

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading workspace...</div>}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/interview/:id" element={<InterviewReplayPage />} />
              <Route path="/mock-interview" element={
                <ProtectedRoute>
                  <MockInterviewPage />
                </ProtectedRoute>
              } />
              <Route path="/dashboard" element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }>
                <Route index element={<DashboardHome />} />
                <Route path="upload" element={<UploadPage />} />
                <Route path="analysis" element={
                  <ErrorBoundary fallback={<div className="flex min-h-[40vh] items-center justify-center rounded-2xl border border-warning/30 bg-warning/10 p-6 text-sm text-foreground">Analysis failed. Check console.</div>}>
                    <AnalysisPage />
                  </ErrorBoundary>
                } />
                <Route path="optimize" element={<OptimizePage />} />
                <Route path="preview" element={<ResumePreviewPage />} />
                <Route path="interview-prep" element={<InterviewPrepPage />} />
                <Route path="mock-interview" element={<MockInterviewPage />} />
                <Route path="feedback" element={<FeedbackPage />} />
                <Route path="history" element={<InterviewHistoryPage />} />
                <Route path="progress" element={<ProgressPage />} />
                <Route path="admin" element={<AdminMetricsPage />} />
                <Route path="profile" element={<ProfilePage />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
