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
          className="mb-1.5 block font-tech text-[10.5px] uppercase tracking-[0.12em] text-[#A2AD9B]"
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
          className={`h-[50px] w-full rounded-[11px] border bg-[#0D100B] px-3.5 font-sans text-[14px] text-[#F5F7F2] placeholder:text-[#858F7D] transition-colors duration-150 focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-55 ${
            rightAdornment ? 'pr-12' : ''
          } ${
            error
              ? 'border-[#E86F51]/65 focus:border-[#E86F51] focus:ring-[#E86F51]/20'
              : 'border-white/10 hover:border-white/[0.18] focus:border-[#B4EE2B]/55 focus:ring-[#B4EE2B]/20'
          } ${className}`}
          {...props}
        />
        {rightAdornment && (
          <div className="absolute inset-y-0 right-1.5 flex items-center">{rightAdornment}</div>
        )}
      </div>

      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-[12px] text-[#F6BEB0]">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="mt-1.5 text-[12px] text-[#8E9886]">
          {hint}
        </p>
      ) : null}
    </div>
  );
});
