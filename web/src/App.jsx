import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { AppProvider } from './context/AppContext';
import { CustomCursor } from './components/CustomCursor';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PageTransition } from './components/motion/MotionPrimitives';
import { LoadingState } from './components/shared/StateBlocks';
import { prefetchRoute } from './lib/routePrefetch';

if (typeof window !== 'undefined') {
  prefetchRoute(window.location.pathname);
}

const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const BusinessPage = lazy(() => import('./pages/BusinessPage').then((m) => ({ default: m.BusinessPage })));
const PredictPage = lazy(() => import('./pages/PredictPage').then((m) => ({ default: m.PredictPage })));
const AnalysisPage = lazy(() => import('./pages/AnalysisPage').then((m) => ({ default: m.AnalysisPage })));
const DonationPage = lazy(() => import('./pages/DonationPage').then((m) => ({ default: m.DonationPage })));
const ChatPage = lazy(() => import('./pages/ChatPage').then((m) => ({ default: m.ChatPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));

const ROUTE_TITLES = {
  '/': 'Verdant — AI Food Waste Reduction & Donation Advisory',
  '/login': 'Sign In — Verdant',
  '/signup': 'Create Account — Verdant',
  '/dashboard': 'Food Waste Dashboard — Verdant',
  '/business': 'Business Profiles & Team — Verdant',
  '/predict': 'SVR Food Waste Predictor — Verdant',
  '/analysis': 'Exploratory Waste Analysis — Verdant',
  '/donations': 'Donation Advisory — Verdant',
  '/chat': 'Food Safety Assistant — Verdant',
  '/about': 'Methodology & SDG 12.3 — Verdant',
};

function RouteFallback() {
  return (
    <div className="mx-auto min-h-[100dvh] max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <LoadingState message="Loading workspace..." />
    </div>
  );
}

function AnimatedAppRoutes() {
  const location = useLocation();

  useEffect(() => {
    document.title = ROUTE_TITLES[location.pathname] || 'Verdant — AI Food Waste Reduction & Donation Advisory';
  }, [location.pathname]);

  return (
    <Layout>
      <AnimatePresence mode="wait" initial={false}>
        <PageTransition key={location.pathname} routeKey={location.pathname}>
          <Suspense fallback={<RouteFallback />}>
            <Routes location={location}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<AuthPage defaultMode="login" />} />
              <Route path="/signup" element={<AuthPage defaultMode="signup" />} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/business"
                element={
                  <ProtectedRoute>
                    <BusinessPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/predict"
                element={
                  <ProtectedRoute>
                    <PredictPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/analysis" element={<AnalysisPage />} />
              <Route
                path="/donations"
                element={
                  <ProtectedRoute>
                    <DonationPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </PageTransition>
      </AnimatePresence>
    </Layout>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <CustomCursor />
        <BrowserRouter>
          <AnimatedAppRoutes />
        </BrowserRouter>
      </AppProvider>
    </MotionConfig>
  );
}
