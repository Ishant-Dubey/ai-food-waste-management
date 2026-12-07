import { cn } from '@/lib/utils';

const VARIANT_CLASSES = {
  primary: 'verdant-surface',
  elevated: 'verdant-surface-elevated',
  accent: 'verdant-surface-accent',
};

/**
 * Standardized three-tier surface container:
 * - primary: solid dark olive card (#11150C) with subtle border
 * - elevated: slightly lighter surface for secondary/control zones
 * - accent: lime-tinted border reserved for priority metrics & active verdicts
 */
export function SurfaceCard({
  as: Component = 'div',
  variant = 'primary',
  interactive = false,
  className = '',
  children,
  ...rest
}) {
  return (
    <Component
      className={cn(
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        interactive && 'verdant-surface-hover',
        className
      )}
      {...rest}
    >
      {children}
    </Component>
  );
}
