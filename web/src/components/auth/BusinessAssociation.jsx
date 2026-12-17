import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Building2, Check, ShieldCheck, Users } from 'lucide-react';
import { EASE_EDITORIAL } from '../../lib/motion';
import { AuthInput } from './AuthInput';
import { FacilityTypePicker } from './FacilityTypePicker';
import { InviteCodeInput } from './InviteCodeInput';

const WORKSPACE_MODES = [
  {
    id: 'create',
    icon: Building2,
    title: 'Create a new workspace',
    description: 'Set up your business and become its owner. Invite your team members later.',
  },
  {
    id: 'join',
    icon: Users,
    title: 'Join an existing workspace',
    description: "Already invited by a business owner? Enter your team's invitation code.",
  },
];

export function BusinessAssociation({
  workspaceMode,
  onSelectMode,
  businessName,
  onBusinessNameChange,
  businessType,
  onBusinessTypeChange,
  locationText,
  onLocationChange,
  inviteCode,
  onInviteCodeChange,
  fieldErrors = {},
  disabled = false,
}) {
  const prefersReduced = useReducedMotion();

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Workspace setup option" className="space-y-2.5">
        {WORKSPACE_MODES.map((option) => {
          const Icon = option.icon;
          const isSelected = workspaceMode === option.id;

          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onSelectMode(option.id)}
              className={`group flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6FA32]/40 disabled:cursor-not-allowed disabled:opacity-55 ${
                isSelected
                  ? 'border-[#C6FA32]/75 bg-gradient-to-b from-[#1A2210] to-[#11150C] shadow-[0_10px_28px_rgba(0,0,0,0.4)]'
                  : 'border-white/10 bg-[#11150C] hover:border-white/22 hover:bg-[#151A0F]'
              }`}
            >
              <span
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  isSelected
                    ? 'border-[#C6FA32]/45 bg-[#C6FA32]/15 text-[#C6FA32]'
                    : 'border-white/10 bg-[#090D06]/50 text-[#9CA590] group-hover:text-[#F4F6EF]'
                }`}
              >
                <Icon className="h-4.5 w-4.5" aria-hidden="true" />
              </span>

              <span className="min-w-0 flex-1">
                <span className={`block text-[14px] font-semibold ${isSelected ? 'text-[#C6FA32]' : 'text-[#F4F6EF]'}`}>
                  {option.title}
                </span>
                <span className="mt-0.5 block text-[12.5px] leading-relaxed text-[#9CA590]">
                  {option.description}
                </span>
              </span>

              <span
                className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                  isSelected
                    ? 'border-[#C6FA32] bg-[#C6FA32] text-[#080A07]'
                    : 'border-white/15 bg-transparent text-transparent'
                }`}
                aria-hidden="true"
              >
                <Check className="h-3 w-3 stroke-[2.8]" />
              </span>
            </button>
          );
        })}
      </div>

      {fieldErrors.workspaceMode && (
        <p role="alert" className="text-[12px] text-[#F4B4A6]">
          {fieldErrors.workspaceMode}
        </p>
      )}

      <AnimatePresence mode="wait">
        {workspaceMode === 'create' && (
          <motion.div
            key="workspace-create"
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
            className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0B0E08]/90 p-4"
          >
            <AuthInput
              id="auth-biz-name"
              label="Business Name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              disabled={disabled}
              value={businessName}
              onChange={(e) => onBusinessNameChange(e.target.value)}
              placeholder="FreshMart Downtown"
              error={fieldErrors.businessName}
            />

            <FacilityTypePicker
              value={businessType}
              onChange={onBusinessTypeChange}
              disabled={disabled}
            />

            <AuthInput
              id="auth-biz-loc"
              label="Location (Optional)"
              type="text"
              maxLength={120}
              disabled={disabled}
              value={locationText}
              onChange={(e) => onLocationChange(e.target.value)}
              placeholder="Seattle, WA"
              error={fieldErrors.locationText}
            />

            <div className="flex items-center gap-2 rounded-lg border border-[#C6FA32]/20 bg-[#C6FA32]/[0.06] px-3 py-2 font-tech text-[11px] text-[#D7DDD0]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#C6FA32]" aria-hidden="true" />
              <span>You will become the workspace owner.</span>
            </div>
          </motion.div>
        )}

        {workspaceMode === 'join' && (
          <motion.div
            key="workspace-join"
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
          >
            <InviteCodeInput
              value={inviteCode}
              onChange={onInviteCodeChange}
              error={fieldErrors.inviteCode}
              disabled={disabled}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
