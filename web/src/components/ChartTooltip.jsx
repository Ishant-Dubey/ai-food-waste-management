export function ChartTooltip({ active, payload, label, unit = 'kg' }) {
  if (!active || !payload || payload.length === 0) return null;

  const firstPayload = payload[0]?.payload;
  const sampleCount = firstPayload?.records ?? firstPayload?.count;

  return (
    <div className="rounded-xl border border-[#B4EE2B]/30 bg-[#0C0F0A] px-3.5 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.7)]">
      {label && (
        <div className="mb-1.5 flex items-center justify-between gap-4 border-b border-white/10 pb-1 font-tech text-[11.5px] uppercase tracking-wider text-[#B2BCAA]">
          <span>{label}</span>
          {typeof sampleCount === 'number' && (
            <span className="text-[#8E9886]">n = {sampleCount.toLocaleString('en-US')}</span>
          )}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey || entry.name} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-[#D5DCCF]">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color || '#B4EE2B' }}
                aria-hidden="true"
              />
              {entry.name}
            </span>
            <span className="font-tech font-medium tabular-nums text-[#F5F7F2]">
              {typeof entry.value === 'number' ? entry.value.toLocaleString('en-US') : entry.value}
              {entry.unit !== undefined ? ` ${entry.unit}` : unit ? ` ${unit}` : ''}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
