import { CheckCircle2, ShieldCheck, ThermometerSnowflake, Users } from 'lucide-react';
import { FACILITY_OPTIONS } from './authConfig';

const CATEGORY_BENCHMARKS = [
  { name: 'Prepared Food', rate: '7.61%', pct: 84 },
  { name: 'Bakery', rate: '4.83%', pct: 54 },
  { name: 'Fruits', rate: '4.21%', pct: 47 },
];

export function DestinationPreview({ destination, selectedFacilityType, workspaceMode }) {
  const path = destination?.path || '/dashboard';
  const DestIcon = destination?.icon;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
        <div className="flex items-center gap-2.5">
          {DestIcon && (
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#B4EE2B]/35 bg-[#B4EE2B]/12 text-[#B4EE2B]">
              <DestIcon className="h-4 w-4" aria-hidden="true" />
            </span>
          )}
          <div>
            <div className="font-tech text-[10px] uppercase tracking-[0.14em] text-[#B4EE2B]">
              {destination?.tag || 'WORKSPACE PREVIEW'}
            </div>
            <div className="text-sm font-semibold text-[#F6F8F3]">{destination?.previewTitle}</div>
          </div>
        </div>
        <span className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 font-tech text-[10px] text-[#A2AD9B]">
          2025 Benchmark
        </span>
      </div>

      {path === '/predict' && (
        <div className="space-y-3.5">
          <p className="text-[12.5px] leading-relaxed text-[#A9B3A1]">{destination?.previewSubtitle}</p>

          <div className="grid grid-cols-2 gap-2">
            {FACILITY_OPTIONS.map((fac) => {
              const Icon = fac.icon;
              const isHighlighted = selectedFacilityType ? fac.value === selectedFacilityType : fac.value === 'Supermarket';
              return (
                <div
                  key={fac.value}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 font-tech text-[11px] transition-colors ${
                    isHighlighted
                      ? 'border-[#B4EE2B]/50 bg-[#B4EE2B]/12 text-[#B4EE2B]'
                      : 'border-white/[0.08] bg-[#0A0D08]/45 text-[#A2AD9B]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{fac.label}</span>
                </div>
              );
            })}
          </div>

          <div className="verdant-sub-surface p-3">
            <div className="flex items-center justify-between font-tech text-[10.5px]">
              <span className="inline-flex items-center gap-1.5 text-[#D5DCCF]">
                <ThermometerSnowflake className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
                Cold-Chain Reference Band
              </span>
              <span className="text-[#B4EE2B]">1°C – 4°C</span>
            </div>
            <div className="relative mt-2.5 h-2 w-full rounded-full bg-white/[0.08]">
              <div className="absolute top-0 bottom-0 left-[34%] w-[16%] rounded-full bg-[#B4EE2B]/45" />
              <span className="absolute top-1/2 left-[40%] h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#070907] bg-[#B4EE2B]" />
            </div>
          </div>
        </div>
      )}

      {path === '/donations' && (
        <div className="space-y-3.5">
          <p className="text-[12.5px] leading-relaxed text-[#A9B3A1]">{destination?.previewSubtitle}</p>

          <div className="space-y-2">
            {[
              { step: '01', label: 'Thermal & shelf-life window check', badge: 'Rule-gated' },
              { step: '02', label: 'On-site visual & seal verification', badge: 'Human check' },
              { step: '03', label: 'Partner handoff & audit record', badge: 'SDG 12.3' },
            ].map((row) => (
              <div
                key={row.step}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0A0D08]/45 px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-tech text-[10px] text-[#B4EE2B]">{row.step}</span>
                  <span className="truncate text-[12px] text-[#E4E9DF]">{row.label}</span>
                </div>
                <span className="shrink-0 rounded-full border border-[#B4EE2B]/30 bg-[#B4EE2B]/10 px-2 py-0.5 font-tech text-[10px] text-[#B4EE2B]">
                  {row.badge}
                </span>
              </div>
            ))}
          </div>

          <div className="verdant-sub-surface flex items-center justify-between px-3.5 py-2.5 font-tech text-[11px]">
            <span className="text-[#A2AD9B]">2025 High-Tier Donation Benchmark</span>
            <span className="font-semibold text-[#B4EE2B] tabular-nums">48.0%</span>
          </div>
        </div>
      )}

      {path === '/business' && (
        <div className="space-y-3.5">
          <p className="text-[12.5px] leading-relaxed text-[#A9B3A1]">{destination?.previewSubtitle}</p>

          <div className="space-y-2">
            {[
              { role: 'Owner', scope: 'Workspace settings & invite rotation', active: workspaceMode !== 'join' },
              { role: 'Manager', scope: 'Team membership & handover review', active: false },
              { role: 'Member', scope: 'Batch logging & SVR predictions', active: workspaceMode === 'join' },
            ].map((item) => (
              <div
                key={item.role}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                  item.active
                    ? 'border-[#B4EE2B]/40 bg-[#B4EE2B]/10'
                    : 'border-white/[0.08] bg-[#0A0D08]/45'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Users className={`h-3.5 w-3.5 shrink-0 ${item.active ? 'text-[#B4EE2B]' : 'text-[#8E9886]'}`} aria-hidden="true" />
                  <span className="truncate text-[12px] text-[#E4E9DF]">{item.scope}</span>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 font-tech text-[10px] ${
                    item.active
                      ? 'bg-[#B4EE2B] font-semibold text-[#070907]'
                      : 'border border-white/12 text-[#A2AD9B]'
                  }`}
                >
                  {item.role}
                </span>
              </div>
            ))}
          </div>

          <div className="verdant-sub-surface flex items-center justify-between px-3.5 py-2.5 font-tech text-[11px]">
            <span className="text-[#A2AD9B]">Team Invite Format</span>
            <span className="tracking-wider text-[#B4EE2B]">VRD-XXXX-XXXX</span>
          </div>
        </div>
      )}

      {path === '/dashboard' && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-3 gap-2">
            <div className="verdant-sub-surface p-2.5">
              <div className="font-tech text-[9.5px] uppercase tracking-wider text-[#8E9886]">2025 Total</div>
              <div className="mt-1 font-sans text-base font-semibold text-[#F5F7F2] tabular-nums">46,179 kg</div>
            </div>
            <div className="verdant-sub-surface p-2.5">
              <div className="font-tech text-[9.5px] uppercase tracking-wider text-[#8E9886]">Waste Rate</div>
              <div className="mt-1 font-sans text-base font-semibold text-[#B4EE2B] tabular-nums">4.88%</div>
            </div>
            <div className="verdant-sub-surface p-2.5">
              <div className="font-tech text-[9.5px] uppercase tracking-wider text-[#8E9886]">Donations</div>
              <div className="mt-1 font-sans text-base font-semibold text-[#F5F7F2] tabular-nums">1,056</div>
            </div>
          </div>

          <div className="verdant-sub-surface space-y-2 p-3">
            <div className="flex items-center justify-between font-tech text-[10px] uppercase tracking-wider text-[#8E9886]">
              <span>2025 Category Waste Share</span>
              <span>8,000 rows</span>
            </div>
            {CATEGORY_BENCHMARKS.map((cat, idx) => (
              <div key={cat.name} className="space-y-1">
                <div className="flex items-center justify-between font-tech text-[11px]">
                  <span className="text-[#D5DCCF]">{cat.name}</span>
                  <span className={idx === 0 ? 'text-[#B4EE2B]' : 'text-[#A2AD9B]'}>{cat.rate}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                  <div
                    className={`h-full rounded-full ${idx === 0 ? 'bg-[#B4EE2B]' : 'bg-white/30'}`}
                    style={{ width: `${cat.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 font-tech text-[10.5px] text-[#8E9886]">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
          <span>Private business workspace</span>
        </span>
        <span className="inline-flex items-center gap-1 text-[#A2AD9B]">
          <CheckCircle2 className="h-3 w-3 text-[#B4EE2B]" aria-hidden="true" />
          <span>2025 Archive Ready</span>
        </span>
      </div>
    </div>
  );
}
