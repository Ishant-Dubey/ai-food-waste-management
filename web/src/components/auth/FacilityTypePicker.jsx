import { Check } from 'lucide-react';
import { FACILITY_OPTIONS } from './authConfig';

export function FacilityTypePicker({ value, onChange, disabled = false }) {
  return (
    <div>
      <span id="signup-facility-label" className="mb-2 block font-tech text-[10.5px] uppercase tracking-[0.12em] text-[#9CA590]">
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
              className={`group relative flex min-h-[60px] items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6FA32]/40 disabled:cursor-not-allowed disabled:opacity-55 ${
                selected
                  ? 'border-[#C6FA32]/75 bg-[#C6FA32]/12 text-[#F5F7F1]'
                  : 'border-white/10 bg-[#0C0F08] text-[#B4BCA9] hover:border-white/25 hover:bg-[#11150C] hover:text-[#F4F6EF]'
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                  selected
                    ? 'border-[#C6FA32]/45 bg-[#C6FA32]/15 text-[#C6FA32]'
                    : 'border-white/10 bg-white/[0.03] text-[#8C9580] group-hover:text-[#D7DDD0]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>

              <span className="min-w-0 flex-1">
                <span className={`block truncate text-[12.5px] font-medium ${selected ? 'text-[#C6FA32]' : 'text-[#F4F6EF]'}`}>
                  {option.label}
                </span>
                <span className="block truncate font-tech text-[10px] text-[#8C9580]">{option.hint}</span>
              </span>

              {selected && (
                <span
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#C6FA32] text-[#080A07]"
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
