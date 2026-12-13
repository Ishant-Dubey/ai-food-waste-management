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
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#C6FA32]/35 bg-[#C6FA32]/12 text-[#C6FA32]">
              <DestIcon className="h-4 w-4" aria-hidden="true" />
            </span>
          )}
          <div>
            <div className="font-tech text-[10px] uppercase tracking-[0.14em] text-[#C6FA32]">
              {destination?.tag || 'WORKSPACE PREVIEW'}
            </div>
            <div className="text-sm font-semibold text-[#F5F7F1]">{destination?.previewTitle}</div>
          </div>
        </div>
        <span className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 font-tech text-[10px] text-[#9CA590]">
          2025 Benchmark
        </span>
      </div>

      {path === '/predict' && (
        <div className="space-y-3.5">
          <p className="text-[12.5px] leading-relaxed text-[#A3AC97]">{destination?.previewSubtitle}</p>

          <div className="grid grid-cols-2 gap-2">
            {FACILITY_OPTIONS.map((fac) => {
              const Icon = fac.icon;
              const isHighlighted = selectedFacilityType ? fac.value === selectedFacilityType : fac.value === 'Supermarket';
              return (
                <div
                  key={fac.value}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 font-tech text-[11px] transition-colors ${
                    isHighlighted
                      ? 'border-[#C6FA32]/50 bg-[#C6FA32]/12 text-[#C6FA32]'
                      : 'border-white/[0.07] bg-[#0B0E08]/80 text-[#9CA590]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{fac.label}</span>
                </div>
              );
            })}
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0B0E08]/90 p-3">
            <div className="flex items-center justify-between font-tech text-[10.5px]">
              <span className="inline-flex items-center gap-1.5 text-[#D7DDD0]">
                <ThermometerSnowflake className="h-3.5 w-3.5 text-[#C6FA32]" aria-hidden="true" />
                Cold-Chain Reference Band
              </span>
              <span className="text-[#C6FA32]">1°C – 4°C</span>
            </div>
            <div className="relative mt-2.5 h-2 w-full rounded-full bg-white/[0.08]">
              <div className="absolute top-0 bottom-0 left-[34%] w-[16%] rounded-full bg-[#C6FA32]/45" />
              <span className="absolute top-1/2 left-[40%] h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#080A07] bg-[#C6FA32]" />
            </div>
          </div>
        </div>
      )}

      {path === '/donations' && (
        <div className="space-y-3.5">
          <p className="text-[12.5px] leading-relaxed text-[#A3AC97]">{destination?.previewSubtitle}</p>

          <div className="space-y-2">
            {[
              { step: '01', label: 'Thermal & shelf-life window check', badge: 'Rule-gated' },
              { step: '02', label: 'On-site visual & seal verification', badge: 'Human check' },
              { step: '03', label: 'Partner handoff & D1 audit record', badge: 'SDG 12.3' },
            ].map((row) => (
              <div
                key={row.step}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#0B0E08]/85 px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-tech text-[10px] text-[#C6FA32]">{row.step}</span>
                  <span className="truncate text-[12px] text-[#E4E9DC]">{row.label}</span>
                </div>
                <span className="shrink-0 rounded-full border border-[#C6FA32]/30 bg-[#C6FA32]/10 px-2 py-0.5 font-tech text-[10px] text-[#C6FA32]">
                  {row.badge}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0B0E08]/90 px-3.5 py-2.5 font-tech text-[11px]">
            <span className="text-[#9CA590]">2025 High-Tier Donation Benchmark</span>
            <span className="font-semibold text-[#C6FA32] tabular-nums">48.0%</span>
          </div>
        </div>
      )}

      {path === '/business' && (
        <div className="space-y-3.5">
          <p className="text-[12.5px] leading-relaxed text-[#A3AC97]">{destination?.previewSubtitle}</p>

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
                    ? 'border-[#C6FA32]/40 bg-[#C6FA32]/10'
                    : 'border-white/[0.07] bg-[#0B0E08]/85'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Users className={`h-3.5 w-3.5 shrink-0 ${item.active ? 'text-[#C6FA32]' : 'text-[#8C9580]'}`} aria-hidden="true" />
                  <span className="truncate text-[12px] text-[#E4E9DC]">{item.scope}</span>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 font-tech text-[10px] ${
                    item.active
                      ? 'bg-[#C6FA32] font-semibold text-[#080A07]'
                      : 'border border-white/12 text-[#9CA590]'
                  }`}
                >
                  {item.role}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0B0E08]/90 px-3.5 py-2.5 font-tech text-[11px]">
            <span className="text-[#9CA590]">Team Invite Format</span>
            <span className="tracking-wider text-[#C6FA32]">VRD-XXXX-XXXX</span>
          </div>
        </div>
      )}

      {path === '/dashboard' && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-white/[0.07] bg-[#0B0E08]/85 p-2.5">
              <div className="font-tech text-[9.5px] uppercase tracking-wider text-[#8C9580]">2025 Total</div>
              <div className="mt-1 font-sans text-base font-semibold text-[#F4F6EF] tabular-nums">46,179 kg</div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0B0E08]/85 p-2.5">
              <div className="font-tech text-[9.5px] uppercase tracking-wider text-[#8C9580]">Waste Rate</div>
              <div className="mt-1 font-sans text-base font-semibold text-[#C6FA32] tabular-nums">4.88%</div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0B0E08]/85 p-2.5">
              <div className="font-tech text-[9.5px] uppercase tracking-wider text-[#8C9580]">Donations</div>
              <div className="mt-1 font-sans text-base font-semibold text-[#F4F6EF] tabular-nums">1,056</div>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#0B0E08]/90 p-3">
            <div className="flex items-center justify-between font-tech text-[10px] uppercase tracking-wider text-[#8C9580]">
              <span>2025 Category Waste Share</span>
              <span>8,000 rows</span>
            </div>
            {CATEGORY_BENCHMARKS.map((cat, idx) => (
              <div key={cat.name} className="space-y-1">
                <div className="flex items-center justify-between font-tech text-[11px]">
                  <span className="text-[#D7DDD0]">{cat.name}</span>
                  <span className={idx === 0 ? 'text-[#C6FA32]' : 'text-[#9CA590]'}>{cat.rate}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                  <div
                    className={`h-full rounded-full ${idx === 0 ? 'bg-[#C6FA32]' : 'bg-white/30'}`}
                    style={{ width: `${cat.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 font-tech text-[10.5px] text-[#8C9580]">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-[#C6FA32]" aria-hidden="true" />
          <span>Tenant-isolated D1 workspace</span>
        </span>
        <span className="inline-flex items-center gap-1 text-[#9CA590]">
          <CheckCircle2 className="h-3 w-3 text-[#C6FA32]" aria-hidden="true" />
          <span>2025 Archive Ready</span>
        </span>
      </div>
    </div>
  );
}
