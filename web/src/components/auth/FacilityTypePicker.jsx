import { Check } from 'lucide-react';
import { FACILITY_OPTIONS } from './authConfig';

export function FacilityTypePicker({ value, onChange, disabled = false }) {
  return (
    <div>
      <span id="signup-facility-label" className="mb-2 block font-tech text-[10.5px] uppercase tracking-[0.12em] text-[#A2AD9B]">
        Facility Type
      </span>

      <div role="radiogroup" aria-labelledby="signup-facility-label" className="grid grid-cols-2 gap-2.5">
        {FACILITY_OPTIONS.map((option) => {
          const Icon = option.icon;
          const selected = value === option.value;

          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={`group relative flex min-h-[60px] items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4EE2B]/40 disabled:cursor-not-allowed disabled:opacity-55 ${
                selected
                  ? 'border-[#B4EE2B]/75 bg-[#B4EE2B]/12 text-[#F6F8F3]'
                  : 'border-white/10 bg-[#0D100B] text-[#B2BCAA] hover:border-white/25 hover:bg-[#12160f] hover:text-[#F5F7F2]'
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                  selected
                    ? 'border-[#B4EE2B]/45 bg-[#B4EE2B]/15 text-[#B4EE2B]'
                    : 'border-white/10 bg-white/[0.03] text-[#8E9886] group-hover:text-[#D5DCCF]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>

              <span className="min-w-0 flex-1">
                <span className={`block truncate text-[12.5px] font-medium ${selected ? 'text-[#B4EE2B]' : 'text-[#F5F7F2]'}`}>
                  {option.label}
                </span>
                <span className="block truncate font-tech text-[10px] text-[#8E9886]">{option.hint}</span>
              </span>

              {selected && (
                <span
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#B4EE2B] text-[#070907]"
                  aria-hidden="true"
                >
                  <Check className="h-2.5 w-2.5 stroke-[2.8]" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
