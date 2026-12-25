export function StatusPill({ status, children, className = '' }) {
  const styles = {
    lime: 'bg-[#B4EE2B] text-[#070907] border-transparent font-semibold',
    limeOutline: 'bg-[#B4EE2B]/10 text-[#B4EE2B] border-[#B4EE2B]/45',
    amber: 'bg-[#EAB308]/16 text-[#F5C842] border-[#EAB308]/40',
    coral: 'bg-[#E86F51]/18 text-[#F39F8B] border-[#E86F51]/45',
    neutral: 'bg-white/[0.07] text-[#E4E9DF] border-white/15',
    muted: 'bg-transparent text-[#A2AD9B] border-white/12',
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
