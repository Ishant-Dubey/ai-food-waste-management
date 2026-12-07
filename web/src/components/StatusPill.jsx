export function StatusPill({ status, children, className = '' }) {
  const styles = {
    lime: 'bg-[#C6FA32] text-[#080A07] border-transparent font-semibold',
    limeOutline: 'bg-[#C6FA32]/10 text-[#C6FA32] border-[#C6FA32]/45',
    amber: 'bg-[#E8B931]/16 text-[#F2CB57] border-[#E8B931]/40',
    coral: 'bg-[#E86A50]/18 text-[#F49A87] border-[#E86A50]/45',
    neutral: 'bg-white/[0.07] text-[#E4E9DC] border-white/15',
    muted: 'bg-transparent text-[#9CA590] border-white/12',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-tech text-[11.5px] leading-tight tracking-tight ${
        styles[status] || styles.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}
