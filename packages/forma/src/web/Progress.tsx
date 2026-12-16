import type { HTMLAttributes, ReactElement } from 'react';
import type { ProgressProps, SkeletonProps } from '../contracts';
import { cx } from './cx';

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
export type WebSkeletonProps = SkeletonProps &
  Omit<HTMLAttributes<HTMLSpanElement>, 'children'>;

/** aria-hidden placeholder; your style is merged after the size styles. */
export function Skeleton({
  width,
  height = 16,
  radius,
  className,
  style,
  ...rest
}: WebSkeletonProps): ReactElement {
  return (
    <span
      {...rest}
      aria-hidden="true"
      className={cx('forma-skeleton', className)}
      style={{
        width: toCss(width) ?? '100%',
        height: toCss(height),
        borderRadius: toCss(radius),
        ...style,
      }}
    />
  );
}
