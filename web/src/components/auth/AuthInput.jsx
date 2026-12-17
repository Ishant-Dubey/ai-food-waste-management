import { forwardRef } from 'react';

export const AuthInput = forwardRef(function AuthInput(
  {
    id,
    label,
    hint,
    error,
    rightAdornment = null,
    className = '',
    containerClassName = '',
    disabled = false,
    ...props
  },
  ref
) {
  const errorId = error ? `${id}-error` : undefined;
  const hintId = hint && !error ? `${id}-hint` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={containerClassName}>
      {label && (
        <label
          htmlFor={id}
          className="mb-1.5 block font-tech text-[10.5px] uppercase tracking-[0.12em] text-[#9CA590]"
        >
          {label}
        </label>
      )}

      <div className="relative">
        <input
          ref={ref}
          id={id}
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={`h-[50px] w-full rounded-[11px] border bg-[#0C0F08] px-3.5 font-sans text-[14px] text-[#F4F6EF] placeholder:text-[#848D78] transition-colors duration-150 focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-55 ${
            rightAdornment ? 'pr-12' : ''
          } ${
            error
              ? 'border-[#E86A50]/65 focus:border-[#E86A50] focus:ring-[#E86A50]/20'
              : 'border-white/10 hover:border-white/[0.18] focus:border-[#C6FA32]/55 focus:ring-[#C6FA32]/20'
          } ${className}`}
          {...props}
        />
        {rightAdornment && (
          <div className="absolute inset-y-0 right-1.5 flex items-center">{rightAdornment}</div>
        )}
      </div>

      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-[12px] text-[#F4B4A6]">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="mt-1.5 text-[12px] text-[#8C9580]">
          {hint}
        </p>
      ) : null}
    </div>
  );
});
