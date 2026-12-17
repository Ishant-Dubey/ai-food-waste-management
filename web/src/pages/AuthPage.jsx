import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import { useAuthState, useDataState, useStatusState } from '../context/AppContext';
import { buildGoogleAuthStartUrl } from '../lib/api';
import { EASE_EDITORIAL } from '../lib/motion';
import { AuthLayout } from '../components/auth/AuthLayout';
import { AuthInput } from '../components/auth/AuthInput';
import { PasswordField } from '../components/auth/PasswordField';
import { AuthStatusBanner } from '../components/auth/AuthStatusBanner';
import { GoogleAuthButton, AuthMethodDivider } from '../components/auth/GoogleAuthButton';
import { SignupStepper } from '../components/auth/SignupStepper';
import { BusinessAssociation } from '../components/auth/BusinessAssociation';
import {
  buildAuthPath,
  getDestinationMeta,
  isValidInternalRedirect,
  resolveSafeRedirect,
} from '../components/auth/authConfig';

function AuthPrimaryButton({
  label,
  loadingLabel,
  submitting = false,
  success = false,
  disabled = false,
  showArrow = true,
}) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="group inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#C6FA32] px-6 text-[14px] font-bold text-[#080A07] transition-[transform,background-color,opacity] duration-150 hover:scale-[1.01] hover:bg-[#D4FC65] active:scale-[0.985] disabled:pointer-events-none disabled:opacity-55"
    >
      {success ? (
        <>
          <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          <span>Opening your workspace...</span>
        </>
      ) : submitting ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>{loadingLabel}</span>
        </>
      ) : (
        <>
          <span>{label}</span>
          {showArrow && (
            <ArrowRight
              className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-[3px]"
              aria-hidden="true"
            />
          )}
        </>
      )}
    </button>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVITE_CODE_RE = /^VRD-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

function normalizeApiError(err) {
  if (!err) return 'Authentication failed. Please try again.';
  if (err.status && err.status >= 500) {
    return 'Authentication service is temporarily unavailable. Please try again shortly.';
  }
  const msg = String(err.message || '').trim();
  if (!msg || /failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'Unable to reach the authentication service. Check your connection and try again.';
  }
  return msg;
}

export function AuthPage({ defaultMode = 'login' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const prefersReduced = useReducedMotion();
  const { authStatus, googleAuthEnabled, login, loginWithGoogleTicket, signup } = useAuthState();
  const { refreshAll } = useDataState();
  const { apiStatus, loadingDashboard } = useStatusState();

  const initialMode = location.pathname === '/signup' ? 'signup' : defaultMode;
  const [mode, setMode] = useState(initialMode);
  const [signupStep, setSignupStep] = useState(1);
  const [workspaceMode, setWorkspaceMode] = useState(null); // null | 'create' | 'join'

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('Supermarket');
  const [locationText, setLocationText] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleRedirecting, setGoogleRedirecting] = useState(false);
  const [googleTicketLoading, setGoogleTicketLoading] = useState(false);
  const [authSuccess, setAuthSuccess] = useState(false);

  const redirectTimerRef = useRef(null);
  const completingAuthRef = useRef(false);

  const rawRedirect = searchParams.get('redirect');
  const googleTicket = searchParams.get('google_ticket');
  const oauthError = searchParams.get('oauth_error');
  const hasExplicitRedirect = isValidInternalRedirect(rawRedirect);
  const safeRedirect = resolveSafeRedirect(rawRedirect);
  const destination = getDestinationMeta(safeRedirect);

  useEffect(() => {
    setMode(location.pathname === '/signup' ? 'signup' : defaultMode);
    if (!oauthError) {
      setFormError('');
    }
    setFieldErrors({});
    if (location.pathname === '/login') {
      setSignupStep(1);
    }
  }, [location.pathname, defaultMode, oauthError]);

  useEffect(() => {
    if (!oauthError) return;
    setFormError(oauthError);
    const cleaned = new URL(window.location.href);
    cleaned.searchParams.delete('oauth_error');
    window.history.replaceState(null, '', `${cleaned.pathname}${cleaned.search}${cleaned.hash}`);
  }, [oauthError]);

  useEffect(() => {
    if (!googleTicket) return undefined;
    let mounted = true;
    completingAuthRef.current = true;
    setGoogleTicketLoading(true);
    setFormError('');

    loginWithGoogleTicket(googleTicket)
      .then(() => {
        if (!mounted) return;
        setGoogleTicketLoading(false);
        completeAndRedirect();
      })
      .catch((err) => {
        if (!mounted) return;
        completingAuthRef.current = false;
        setGoogleTicketLoading(false);
        setFormError(normalizeApiError(err));
        const cleaned = new URL(window.location.href);
        cleaned.searchParams.delete('google_ticket');
        window.history.replaceState(null, '', `${cleaned.pathname}${cleaned.search}${cleaned.hash}`);
      });

    return () => {
      mounted = false;
    };
  }, [googleTicket, loginWithGoogleTicket]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (authStatus === 'authenticated' && !completingAuthRef.current) {
      navigate(safeRedirect, { replace: true });
    }
  }, [authStatus, navigate, safeRedirect]);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const clearFieldError = (field) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (formError) setFormError('');
  };

  const completeAndRedirect = () => {
    setAuthSuccess(true);
    const delayMs = prefersReduced ? 0 : 210;
    redirectTimerRef.current = window.setTimeout(() => {
      navigate(safeRedirect, { replace: true });
    }, delayMs);
  };

  const validateLogin = () => {
    const next = {};
    const cleanEmail = email.trim();
    if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
      next.email = 'Enter a valid work email address.';
    }
    if (!password) {
      next.password = 'Enter your password.';
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const validateSignupStep1 = () => {
    const next = {};
    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    if (cleanName.length < 2 || cleanName.length > 100) {
      next.fullName = 'Full name must be between 2 and 100 characters.';
    }
    if (!cleanEmail || !EMAIL_RE.test(cleanEmail) || cleanEmail.length > 160) {
      next.email = 'Enter a valid work email address.';
    }
    if (password.length < 8 || password.length > 128) {
      next.password = 'Password must be between 8 and 128 characters.';
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const validateSignupStep2 = () => {
    const next = {};
    if (!workspaceMode) {
      next.workspaceMode = 'Choose whether to create a new workspace or join an existing one.';
    } else if (workspaceMode === 'create') {
      const cleanBiz = businessName.trim();
      if (cleanBiz.length < 2 || cleanBiz.length > 120) {
        next.businessName = 'Business name must be between 2 and 120 characters.';
      }
    } else if (workspaceMode === 'join') {
      const cleanCode = inviteCode.trim().toUpperCase();
      if (!cleanCode) {
        next.inviteCode = 'Enter your team invitation code.';
      } else if (!INVITE_CODE_RE.test(cleanCode)) {
        next.inviteCode = 'Invitation codes use the VRD-XXXX-XXXX format.';
      }
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleContinueToWorkspace = () => {
    setFormError('');
    if (!validateSignupStep1()) return;
    setSignupStep(2);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (apiStatus === 'offline' || submitting || authSuccess) return;

    setFormError('');

    if (mode === 'login') {
      if (!validateLogin()) return;
      setSubmitting(true);
      completingAuthRef.current = true;
      try {
        await login({ email: email.trim(), password });
        completeAndRedirect();
      } catch (err) {
        completingAuthRef.current = false;
        setFormError(normalizeApiError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (signupStep === 1) {
      handleContinueToWorkspace();
      return;
    }

    if (!validateSignupStep1()) {
      setSignupStep(1);
      return;
    }
    if (!validateSignupStep2()) return;

    setSubmitting(true);
    completingAuthRef.current = true;
    try {
      const payload = {
        full_name: fullName.trim(),
        email: email.trim(),
        password,
      };
      if (workspaceMode === 'join') {
        payload.invite_code = inviteCode.trim().toUpperCase();
      } else {
        payload.business_name = businessName.trim();
        payload.business_type = businessType;
        payload.location = locationText.trim();
      }
      await signup(payload);
      completeAndRedirect();
    } catch (err) {
      completingAuthRef.current = false;
      const friendly = normalizeApiError(err);
      if (err?.status === 409) {
        setSignupStep(1);
        setFieldErrors((prev) => ({ ...prev, email: friendly }));
      } else if (err?.status === 404 && workspaceMode === 'join') {
        setFieldErrors((prev) => ({ ...prev, inviteCode: friendly }));
      }
      setFormError(friendly);
    } finally {
      setSubmitting(false);
    }
  };

  const isDisabled = apiStatus === 'offline' || submitting || authSuccess || googleRedirecting || googleTicketLoading;

  const handleGoogleSignIn = () => {
    if (isDisabled) return;
    setFormError('');
    if (googleAuthEnabled === false) {
      setFormError('Google Sign-In is currently unavailable. Please sign in with your email and password.');
      return;
    }
    setGoogleRedirecting(true);
    const targetUrl = buildGoogleAuthStartUrl({
      mode,
      redirect: safeRedirect,
      frontendOrigin: window.location.origin,
    });
    window.location.assign(targetUrl);
  };

  const loginEyebrow = hasExplicitRedirect ? destination.eyebrow : 'WORKSPACE ACCESS / 01';
  const loginHeading = hasExplicitRedirect ? destination.loginTitle : 'Welcome back to';
  const loginAccent = hasExplicitRedirect ? destination.loginAccent : 'Verdant.';
  const loginCopy = hasExplicitRedirect
    ? destination.loginDescription
    : 'Your business operations, forecasts, and donation workflows are waiting.';
  const loginCtaLabel = hasExplicitRedirect ? destination.loginCta : 'Sign in and continue';

  const signupHeading =
    signupStep === 1 ? (
      <>
        Create your <em className="italic text-[#C6FA32]">Verdant</em> account.
      </>
    ) : (
      <>
        Where do you <em className="italic text-[#C6FA32]">work?</em>
      </>
    );

  const signupCopy =
    signupStep === 1
      ? "Start by setting up your account. You'll connect your business workspace next."
      : 'Create a new business workspace or join an existing team.';

  const step2CtaLabel =
    workspaceMode === 'create'
      ? 'Create Workspace'
      : workspaceMode === 'join'
        ? 'Join Workspace'
        : 'Select a workspace option';

  const switchLinkPath =
    mode === 'login' ? buildAuthPath('/signup', searchParams) : buildAuthPath('/login', searchParams);

  const containerMotion = prefersReduced
    ? {}
    : {
        initial: { opacity: 0, y: 10 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.28, ease: EASE_EDITORIAL },
      };

  return (
    <AuthLayout
      mode={mode}
      destination={destination}
      selectedFacilityType={mode === 'signup' && workspaceMode === 'create' ? businessType : null}
      workspaceMode={mode === 'signup' ? workspaceMode : null}
    >
      <motion.section {...containerMotion} aria-labelledby="auth-page-heading" className="space-y-6">
        {/* Heading Block */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 font-tech text-[10.5px] uppercase tracking-[0.16em] text-[#C6FA32]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C6FA32]" aria-hidden="true" />
              <span>{mode === 'login' ? loginEyebrow : 'JOIN THE ECOSYSTEM / 02'}</span>
            </span>
            {hasExplicitRedirect && mode === 'login' && (
              <span className="rounded-full border border-white/12 bg-[#11150C] px-2.5 py-0.5 font-tech text-[10px] text-[#9CA590]">
                → {destination.tag}
              </span>
            )}
          </div>

          <h1
            id="auth-page-heading"
            className="font-editorial text-[34px] leading-[1.08] font-normal text-[#F5F7F1] sm:text-[42px]"
          >
            {mode === 'login' ? (
              <>
                {loginHeading} <em className="italic text-[#C6FA32]">{loginAccent}</em>
              </>
            ) : (
              signupHeading
            )}
          </h1>

          <p className="text-[14px] leading-relaxed text-[#9CA590]">
            {mode === 'login' ? loginCopy : signupCopy}
          </p>
        </div>

        {/* Stepper (Signup only) */}
        {mode === 'signup' && <SignupStepper step={signupStep} onSelectStep={setSignupStep} />}

        {/* Status / Offline / Error / Success Feedback */}
        <AuthStatusBanner
          apiStatus={apiStatus}
          retrying={loadingDashboard}
          onRetry={() => refreshAll()}
          error={formError}
          infoMessage={googleTicketLoading ? 'Completing Google sign-in...' : ''}
          successMessage={authSuccess ? 'Opening your workspace...' : ''}
        />

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {mode === 'login' ? (
            <div className="space-y-4">
              <GoogleAuthButton
                onClick={handleGoogleSignIn}
                loading={googleRedirecting || googleTicketLoading}
                loadingLabel={googleTicketLoading ? 'Completing Google sign-in...' : 'Redirecting to Google...'}
                disabled={isDisabled}
              />

              <AuthMethodDivider label="Or sign in with email" />

              <AuthInput
                id="auth-email"
                label="Work Email"
                type="email"
                required
                autoComplete="email"
                disabled={isDisabled}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError('email');
                }}
                placeholder="ops@yourbusiness.com"
                error={fieldErrors.email}
              />

              <PasswordField
                id="auth-password"
                label="Password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password');
                }}
                autoComplete="current-password"
                disabled={isDisabled}
                placeholder="Enter your password"
                error={fieldErrors.password}
              />

              <div className="pt-1">
                <AuthPrimaryButton
                  label={loginCtaLabel}
                  loadingLabel="Signing in..."
                  submitting={submitting}
                  success={authSuccess}
                  disabled={isDisabled}
                />
              </div>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              {signupStep === 1 ? (
                <motion.div
                  key="signup-step-1"
                  initial={prefersReduced ? false : { opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, x: -12 }}
                  transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
                  className="space-y-4"
                >
                  <GoogleAuthButton
                    onClick={handleGoogleSignIn}
                    loading={googleRedirecting || googleTicketLoading}
                    loadingLabel={googleTicketLoading ? 'Completing Google sign-in...' : 'Redirecting to Google...'}
                    disabled={isDisabled}
                    label="Continue with Google"
                  />

                  <AuthMethodDivider label="Or create with email" />

                  <AuthInput
                    id="auth-name"
                    label="Full Name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    autoComplete="name"
                    disabled={isDisabled}
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      clearFieldError('fullName');
                    }}
                    placeholder="Alex Rivera"
                    error={fieldErrors.fullName}
                  />

                  <AuthInput
                    id="auth-signup-email"
                    label="Work Email"
                    type="email"
                    required
                    autoComplete="email"
                    disabled={isDisabled}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearFieldError('email');
                    }}
                    placeholder="ops@yourbusiness.com"
                    error={fieldErrors.email}
                  />

                  <PasswordField
                    id="auth-signup-password"
                    label="Password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFieldError('password');
                    }}
                    autoComplete="new-password"
                    showRequirements
                    disabled={isDisabled}
                    placeholder="Minimum 8 characters"
                    error={fieldErrors.password}
                  />

                  <div className="pt-1">
                    <AuthPrimaryButton
                      label="Continue to Workspace"
                      loadingLabel="Validating..."
                      disabled={isDisabled}
                    />
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="signup-step-2"
                  initial={prefersReduced ? false : { opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, x: 14 }}
                  transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
                  className="space-y-4"
                >
                  <BusinessAssociation
                    workspaceMode={workspaceMode}
                    onSelectMode={(nextMode) => {
                      setWorkspaceMode(nextMode);
                      clearFieldError('workspaceMode');
                      setFormError('');
                    }}
                    businessName={businessName}
                    onBusinessNameChange={(val) => {
                      setBusinessName(val);
                      clearFieldError('businessName');
                    }}
                    businessType={businessType}
                    onBusinessTypeChange={setBusinessType}
                    locationText={locationText}
                    onLocationChange={setLocationText}
                    inviteCode={inviteCode}
                    onInviteCodeChange={(val) => {
                      setInviteCode(val);
                      clearFieldError('inviteCode');
                    }}
                    fieldErrors={fieldErrors}
                    disabled={isDisabled}
                  />

                  <div className="space-y-2.5 pt-1">
                    <AuthPrimaryButton
                      label={step2CtaLabel}
                      loadingLabel={workspaceMode === 'join' ? 'Joining workspace...' : 'Creating workspace...'}
                      submitting={submitting}
                      success={authSuccess}
                      disabled={isDisabled}
                      showArrow={Boolean(workspaceMode)}
                    />

                    <button
                      type="button"
                      disabled={submitting || authSuccess}
                      onClick={() => {
                        setFormError('');
                        setFieldErrors({});
                        setSignupStep(1);
                      }}
                      className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg font-tech text-[11.5px] text-[#8C9580] transition-colors hover:text-[#F4F6EF] disabled:opacity-50"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Back to account details</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </form>

        {/* Footer mode switch + subtle security note */}
        <div className="space-y-3 border-t border-white/[0.08] pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span className="text-[#9CA590]">
              {mode === 'login' ? 'New to Verdant?' : 'Already have a workspace?'}
            </span>
            <Link
              to={switchLinkPath}
              className="group inline-flex items-center gap-1 font-medium text-[#C6FA32] transition-colors hover:text-[#D4FC65]"
            >
              <span>{mode === 'login' ? 'Create an account' : 'Sign in'}</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>

          <p className="font-tech text-[10.5px] leading-relaxed text-[#848D78]">
            Encrypted session · Public{' '}
            <Link to="/analysis" className="text-[#9CA590] underline decoration-white/15 underline-offset-2 hover:text-[#C6FA32]">
              2025 Analysis
            </Link>{' '}
            &amp;{' '}
            <Link to="/chat" className="text-[#9CA590] underline decoration-white/15 underline-offset-2 hover:text-[#C6FA32]">
              Food Safety Assistant
            </Link>{' '}
            require no sign-in.
          </p>
        </div>
      </motion.section>
    </AuthLayout>
  );
}
