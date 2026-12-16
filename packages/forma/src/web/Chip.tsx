import type { HTMLAttributes, ReactElement } from 'react';
import type { ChipProps } from '../contracts';
import { cx } from './cx';

export type WebChipProps = ChipProps &
  Omit<HTMLAttributes<HTMLSpanElement>, 'children' | 'onClick'>;

/**
 * A toggle chip when `onPress` is given (aria-pressed), otherwise static
 * text. `onRemove` adds a separate, labelled remove button.
 */
export function Chip({
  label,
  selected,
  onPress,
  icon,
  onRemove,
  className,
  ...rest
}: WebChipProps): ReactElement {
  const content = (
    <>
      {icon && (
        <span className="forma-chip-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="forma-chip-label">{label}</span>
    </>
  );
  return (
    <span
      {...rest}
      className={cx('forma-chip', className)}
      data-selected={selected || undefined}
    >
      {onPress ? (
        <button
          type="button"
          className="forma-chip-main forma-focusable"
          aria-pressed={selected ?? false}
          onClick={onPress}
        >
          {content}
        </button>
      ) : (
        <span className="forma-chip-main">{content}</span>
      )}
      {onRemove && (
        <button
          type="button"
          className="forma-chip-remove forma-focusable"
          aria-label={`Remove ${label}`}
          onClick={onRemove}
        >
          <span aria-hidden="true">×</span>
        </button>
      )}
    </span>
  );
}
