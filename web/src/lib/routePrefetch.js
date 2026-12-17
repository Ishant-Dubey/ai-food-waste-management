// Prefetch lazy route chunks on link hover/focus/touch so navigation
// (and its page-transition animation) starts instantly instead of
// waiting on the chunk download after the click.
const loaders = {
  '/': () => import('../pages/LandingPage'),
  '/login': () => import('../pages/AuthPage'),
  '/signup': () => import('../pages/AuthPage'),
  '/dashboard': () => import('../pages/DashboardPage'),
  '/business': () => import('../pages/BusinessPage'),
  '/predict': () => import('../pages/PredictPage'),
  '/analysis': () => import('../pages/AnalysisPage'),
  '/donations': () => import('../pages/DonationPage'),
  '/chat': () => import('../pages/ChatPage'),
  '/about': () => import('../pages/AboutPage'),
};

const prefetched = new Set();

export function prefetchRoute(path) {
  const cleanPath = String(path || '/').split('?')[0];
  const loader = loaders[cleanPath];
  if (!loader || prefetched.has(cleanPath)) return;
  prefetched.add(cleanPath);
  loader().catch(() => {
    prefetched.delete(cleanPath);
  });
}
