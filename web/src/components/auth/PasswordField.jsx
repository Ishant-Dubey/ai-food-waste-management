import { useState } from 'react';
import { Check, Eye, EyeOff } from 'lucide-react';
import { AuthInput } from './AuthInput';

export function PasswordField({
  id = 'auth-password',
  label = 'Password',
  value,
  onChange,
  autoComplete = 'current-password',
  showRequirements = false,
  error,
  disabled = false,
  required = true,
  placeholder = 'Enter your password',
}) {
  const [visible, setVisible] = useState(false);

  const length = value.length;
  const meetsMinLength = length >= 8;
  const withinMaxLength = length <= 128;
  const isValidLength = meetsMinLength && withinMaxLength;
  const progressPct = Math.min(100, Math.round((length / 12) * 100));

  return (
    <div>
      <AuthInput
        id={id}
        label={label}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        error={error}
        rightAdornment={
          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            disabled={disabled}
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-pressed={visible}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#8E9886] transition-colors hover:bg-white/[0.06] hover:text-[#F5F7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4EE2B]/50 disabled:pointer-events-none disabled:opacity-50"
          >
            {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </button>
        }
      />

      {showRequirements && (
        <div className="mt-2 space-y-1.5">
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                !withinMaxLength ? 'bg-[#E86F51]' : meetsMinLength ? 'bg-[#B4EE2B]' : 'bg-[#EAB308]/80'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between font-tech text-[10.5px]">
            <span
              className={`inline-flex items-center gap-1.5 transition-colors ${
                !withinMaxLength
                  ? 'text-[#F6BEB0]'
                  : isValidLength
                    ? 'text-[#B4EE2B]'
                    : 'text-[#8E9886]'
              }`}
            >
              <span
                className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
                  isValidLength ? 'border-[#B4EE2B] bg-[#B4EE2B]/15 text-[#B4EE2B]' : 'border-white/18 text-transparent'
                }`}
                aria-hidden="true"
              >
                <Check className="h-2.5 w-2.5" />
              </span>
              <span>
                {!withinMaxLength ? 'Maximum 128 characters' : 'At least 8 characters'}
              </span>
            </span>
            <span className="tabular-nums text-[#858F7D]">{length}/128</span>
          </div>
        </div>
      )}
    </div>
  );
}
