import { Building2, ChefHat, Coffee, HeartHandshake, LayoutDashboard, ShoppingCart, Sparkles, Utensils } from 'lucide-react';

export const DEFAULT_AUTH_REDIRECT = '/dashboard';

export const PROTECTED_DESTINATIONS = {
  '/dashboard': {
    path: '/dashboard',
    tag: 'SYSTEM DASHBOARD',
    eyebrow: 'WORKSPACE ACCESS / 01',
    loginTitle: 'Access your business',
    loginAccent: 'dashboard.',
    loginDescription:
      'Inspect live D1 batch logs, category waste trends, and operational priorities across your authorized workspaces.',
    loginCta: 'Sign in and view dashboard',
    previewTitle: 'Inventory & Analytics',
    previewSubtitle: 'Live D1 batch tracking paired with 2025 benchmark baselines',
    icon: LayoutDashboard,
  },
  '/predict': {
    path: '/predict',
    tag: 'SVR FORECASTING',
    eyebrow: 'MODEL ACCESS / 02',
    loginTitle: 'Continue to waste',
    loginAccent: 'forecasting.',
    loginDescription:
      'Run RBF Support Vector Regressor predictions calibrated on facility type, storage temperature, and demand.',
    loginCta: 'Sign in and continue',
    previewTitle: 'SVR Prediction Interface',
    previewSubtitle: 'Guided 4-step batch forecasting with cold-chain threshold checks',
    icon: Sparkles,
  },
  '/donations': {
    path: '/donations',
    tag: 'DONATION ADVISORY',
    eyebrow: 'SURPLUS RECOVERY / 03',
    loginTitle: 'Open your donation',
    loginAccent: 'advisory.',
    loginDescription:
      'Verify cold-chain windows, document safety checks, and coordinate surplus food handovers with recipient partners.',
    loginCta: 'Sign in and open advisory',
    previewTitle: 'Donation Lifecycle',
    previewSubtitle: 'Rule-verified cold-chain triage and human handover checklists',
    icon: HeartHandshake,
  },
  '/business': {
    path: '/business',
    tag: 'WORKSPACE SETTINGS',
    eyebrow: 'TEAM & ACCESS / 04',
    loginTitle: 'Manage your business',
    loginAccent: 'workspace.',
    loginDescription:
      'Switch between authorized locations, rotate team invitation codes, and manage member roles in Cloudflare D1.',
    loginCta: 'Sign in to manage workspace',
    previewTitle: 'Team & Workspace Management',
    previewSubtitle: 'Multi-tenant business profiles, roles, and VRD invite codes',
    icon: Building2,
  },
};

export const FACILITY_OPTIONS = [
  {
    value: 'Supermarket',
    label: 'Supermarket',
    hint: 'Retail & produce aisles',
    icon: ShoppingCart,
  },
  {
    value: 'Restaurant',
    label: 'Restaurant',
    hint: 'Dine-in & prep kitchen',
    icon: Utensils,
  },
  {
    value: 'Cloud Kitchen',
    label: 'Cloud Kitchen',
    hint: 'Delivery-only batches',
    icon: ChefHat,
  },
  {
    value: 'Cafeteria',
    label: 'Cafeteria',
    hint: 'Scheduled meal service',
    icon: Coffee,
  },
];

/**
 * Validates that a redirect query parameter targets an internal app route only.
 * Rejects protocol-relative URLs, external origins, control characters, and auth loops.
 */
function parseInternalRedirect(rawRedirect) {
  if (!rawRedirect || typeof rawRedirect !== 'string') return null;
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return null;
  }
  try {
    const parsed = new URL(trimmed, 'https://verdant.local');
    if (parsed.origin !== 'https://verdant.local') return null;
    if (parsed.pathname === '/login' || parsed.pathname === '/signup') return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export function isValidInternalRedirect(rawRedirect) {
  return parseInternalRedirect(rawRedirect) !== null;
}

export function resolveSafeRedirect(rawRedirect) {
  return parseInternalRedirect(rawRedirect) || DEFAULT_AUTH_REDIRECT;
}

export function getDestinationMeta(safeRedirect) {
  const pathOnly = String(safeRedirect || DEFAULT_AUTH_REDIRECT).split(/[?#]/)[0];
  return PROTECTED_DESTINATIONS[pathOnly] || PROTECTED_DESTINATIONS[DEFAULT_AUTH_REDIRECT];
}

export function buildAuthPath(targetRoute, searchParams) {
  const rawRedirect = searchParams?.get?.('redirect');
  if (!isValidInternalRedirect(rawRedirect)) return targetRoute;
  const safe = resolveSafeRedirect(rawRedirect);
  return `${targetRoute}?redirect=${encodeURIComponent(safe)}`;
}
