import React, { useRef, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';

interface ShinyButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'lime' | 'dark' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  loadingLabel?: string;
  success?: boolean;
  successLabel?: string;
  icon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
}

export function ShinyButton({
  variant = 'lime',
  size = 'md',
  loading = false,
  loadingLabel = 'Working…',
  success = false,
  successLabel,
  icon,
  trailingIcon,
  children,
  className = '',
  disabled,
  onMouseMove,
  onMouseLeave,
  ...rest
}: ShinyButtonProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const [spot, setSpot] = useState({ x: 50, y: 20, active: false });
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const sizeClass =
    size === 'sm'
      ? 'px-4 py-2 text-xs rounded-xl gap-1.5 min-h-[36px]'
      : size === 'lg'
        ? 'px-7 py-3.5 text-sm sm:text-[15px] rounded-2xl gap-2.5 min-h-[50px]'
        : 'px-5 py-2.5 text-sm rounded-xl gap-2 min-h-[42px]';

  const surfaceClass =
    variant === 'lime'
      ? 'shiny-btn-surface shiny-btn-lime shiny-sweep font-semibold'
      : variant === 'dark'
        ? 'shiny-btn-surface shiny-btn-dark shiny-sweep font-medium'
        : 'relative overflow-hidden border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-[#F5F7F2] font-medium transition-colors rounded-xl';

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const el = btnRef.current;
    if (el && !disabled && !loading) {
      const rect = el.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * 100;
      const py = ((e.clientY - rect.top) / rect.height) * 100;
      setSpot({ x: px, y: py, active: true });
      const dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
      const dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
      setOffset({ x: dx * 2.5, y: dy * 2 });
    }
    onMouseMove?.(e);
  };

  const handleLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    setSpot((s) => ({ ...s, active: false }));
    setOffset({ x: 0, y: 0 });
    onMouseLeave?.(e);
  };

  const isDisabled = disabled || loading;

  return (
    <button
      ref={btnRef}
      disabled={isDisabled}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={
        variant !== 'ghost'
          ? {
              transform: spot.active
                ? `translate(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px)`
                : undefined,
            }
          : undefined
      }
      className={`group inline-flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A6FF36] disabled:opacity-60 disabled:cursor-not-allowed ${surfaceClass} ${sizeClass} ${className}`}
      {...rest}
    >
      {/* Cursor-reactive specular highlight */}
      {variant !== 'ghost' && spot.active && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-65 transition-opacity duration-150"
          style={{
            background: `radial-gradient(120px circle at ${spot.x}% ${spot.y}%, rgba(255,255,255,${
              variant === 'lime' ? '0.45' : '0.18'
            }), transparent 70%)`,
          }}
        />
      )}

      {/* Glossy upper edge highlight */}
      {variant !== 'ghost' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 top-[1px] h-[36%] rounded-t-[inherit] bg-gradient-to-b from-white/35 to-transparent"
        />
      )}

      <span className="relative z-10 inline-flex items-center gap-2">
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{loadingLabel}</span>
          </>
        ) : success ? (
          <>
            <Check className="h-4 w-4 stroke-[2.5]" />
            <span>{successLabel ?? children}</span>
          </>
        ) : (
          <>
            {icon}
            <span>{children}</span>
            {trailingIcon && (
              <span className="transition-transform duration-200 group-hover:translate-x-0.5">
                {trailingIcon}
              </span>
            )}
          </>
        )}
      </span>
    </button>
  );
}
