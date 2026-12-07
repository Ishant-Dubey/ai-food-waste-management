export function ChartTooltip({ active, payload, label, unit = 'kg' }) {
  if (!active || !payload || payload.length === 0) return null;

  const firstPayload = payload[0]?.payload;
  const sampleCount = firstPayload?.records ?? firstPayload?.count;

  return (
    <div className="rounded-xl border border-[#C6FA32]/30 bg-[#0B0E08] px-3.5 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.7)]">
      {label && (
        <div className="mb-1.5 flex items-center justify-between gap-4 border-b border-white/10 pb-1 font-tech text-[11.5px] uppercase tracking-wider text-[#B4BCA9]">
          <span>{label}</span>
          {typeof sampleCount === 'number' && (
            <span className="text-[#8C9580]">n = {sampleCount.toLocaleString('en-US')}</span>
          )}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey || entry.name} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-[#D7DDD0]">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color || '#C6FA32' }}
                aria-hidden="true"
              />
              {entry.name}
            </span>
            <span className="font-tech font-medium tabular-nums text-[#F4F6EF]">
              {typeof entry.value === 'number' ? entry.value.toLocaleString('en-US') : entry.value}
              {entry.unit !== undefined ? ` ${entry.unit}` : unit ? ` ${unit}` : ''}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
