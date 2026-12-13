import { KeyRound, Users } from 'lucide-react';
import { AuthInput } from './AuthInput';

export function InviteCodeInput({ value, onChange, error, disabled = false }) {
  const handleChange = (e) => {
    const normalized = e.target.value
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 16);
    onChange(normalized);
  };

  return (
    <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0B0E08] p-4">
      <div className="flex items-center gap-2 font-tech text-[10.5px] uppercase tracking-[0.14em] text-[#C6FA32]">
        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
        <span>WORKSPACE INVITATION</span>
      </div>

      <p className="text-[12.5px] leading-relaxed text-[#9CA590]">
        Enter the unique invitation code shared by your workspace owner.
      </p>

      <AuthInput
        id="auth-invite-code"
        label="Invitation Code"
        type="text"
        required
        disabled={disabled}
        value={value}
        onChange={handleChange}
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="off"
        placeholder="VRD-XXXX-XXXX"
        error={error}
        className="font-tech text-[15px] uppercase tracking-[0.18em] placeholder:tracking-[0.18em]"
      />

      <div className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-[#080A07]/70 px-3 py-2 font-tech text-[11px] text-[#A3AC97]">
        <Users className="h-3.5 w-3.5 shrink-0 text-[#C6FA32]" aria-hidden="true" />
        <span>You will join this workspace as a member.</span>
      </div>
    </div>
  );
}
