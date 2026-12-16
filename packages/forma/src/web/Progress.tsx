import type { ReactElement } from 'react';
import type { ProgressProps, SkeletonProps } from '../contracts';

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

/** role=progressbar; omitting `value` makes it indeterminate (no aria-valuenow). */
export function Progress({
  value,
  max = 100,
  label,
}: ProgressProps): ReactElement {
  const determinate = typeof value === 'number';
  const current = determinate ? clamp(value, max) : undefined;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={determinate ? 0 : undefined}
      aria-valuemax={determinate ? max : undefined}
      aria-valuenow={current}
      className="forma-progress"
      data-indeterminate={determinate ? undefined : true}
    >
      <div
        className="forma-progress-fill"
        style={
          determinate
            ? { width: `${((current ?? 0) / max) * 100}%` }
            : undefined
        }
      />
    </div>
  );
}

const toCss = (value: number | string | undefined) =>
  typeof value === 'number' ? `${value}px` : value;

/** Decorative placeholder; the loading container should carry aria-busy. */
export function Skeleton({
  width,
  height = 16,
  radius,
}: SkeletonProps): ReactElement {
  return (
    <span
      aria-hidden="true"
      className="forma-skeleton"
      style={{
        width: toCss(width) ?? '100%',
        height: toCss(height),
        borderRadius: toCss(radius),
      }}
    />
  );
}
