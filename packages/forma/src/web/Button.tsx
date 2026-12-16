import type { ButtonHTMLAttributes, ReactElement } from 'react';
import type { ButtonProps, IconButtonProps } from '../contracts';
import { cx } from './cx';

type NativeButton = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'onClick' | 'disabled'
>;

export type WebButtonProps = ButtonProps & NativeButton;

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  iconStart,
  iconEnd,
  onPress,
  children,
  className,
  type = 'button',
  ...rest
}: WebButtonProps): ReactElement {
  return (
    <button
      {...rest}
      type={type}
      className={cx('forma-button', 'forma-focusable', className)}
      data-variant={variant}
      data-size={size}
      disabled={disabled}
      // A loading button stays focusable so focus is not lost mid-action.
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      onClick={(event) => {
        // Also stops a loading submit button from submitting again.
        if (loading) event.preventDefault();
        else onPress?.();
      }}
    >
      {loading ? (
        <span className="forma-spinner" aria-hidden="true" />
      ) : (
        iconStart && (
          <span className="forma-button-icon" aria-hidden="true">
            {iconStart}
          </span>
        )
      )}
      <span className="forma-button-label">{children}</span>
      {iconEnd && !loading && (
        <span className="forma-button-icon" aria-hidden="true">
          {iconEnd}
        </span>
      )}
    </button>
  );
}

export type WebIconButtonProps = IconButtonProps & NativeButton;

export function IconButton({
  label,
  icon,
  variant = 'ghost',
  size = 'md',
  disabled = false,
  onPress,
  className,
  type = 'button',
  ...rest
}: WebIconButtonProps): ReactElement {
  return (
    <button
      {...rest}
      type={type}
      aria-label={label}
      className={cx('forma-icon-button', 'forma-focusable', className)}
      data-variant={variant}
      data-size={size}
      disabled={disabled}
      onClick={() => onPress?.()}
    >
      <span className="forma-icon" aria-hidden="true">
        {icon}
      </span>
    </button>
  );
}
