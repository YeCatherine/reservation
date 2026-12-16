import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactElement,
} from 'react';
import type { ButtonProps, IconButtonProps } from '../contracts';
import { cx } from './cx';

type NativeButton = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'onClick' | 'disabled'
>;

type LinkAttributes = Pick<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'href' | 'target' | 'rel' | 'download' | 'hrefLang' | 'referrerPolicy'
>;

export type WebButtonProps = ButtonProps &
  NativeButton &
  LinkAttributes & {
    /**
     * Renders a link (anchor element) styled as a button. Implied by `href`. A disabled or
     * loading link drops its href, so it cannot be followed.
     */
    as?: 'button' | 'a';
  };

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
  as,
  href,
  target,
  rel,
  download,
  hrefLang,
  referrerPolicy,
  ...rest
}: WebButtonProps): ReactElement {
  const content = (
    <>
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
    </>
  );
  const shared = {
    'data-variant': variant,
    'data-size': size,
    'aria-busy': loading || undefined,
  };
  if (as === 'a' || href !== undefined) {
    const inert = disabled || loading;
    const anchorRest = rest as AnchorHTMLAttributes<HTMLAnchorElement>;
    return (
      <a
        {...anchorRest}
        {...shared}
        className={cx('forma-button', 'forma-focusable', className)}
        href={inert ? undefined : href}
        target={target}
        rel={rel}
        download={download}
        hrefLang={hrefLang}
        referrerPolicy={referrerPolicy}
        aria-disabled={inert || undefined}
        onClick={(event) => {
          if (inert) event.preventDefault();
          else onPress?.();
        }}
      >
        {content}
      </a>
    );
  }
  return (
    <button
      {...rest}
      {...shared}
      className={cx('forma-button', 'forma-focusable', className)}
      type={type}
      disabled={disabled}
      // A loading button stays focusable so focus is not lost mid-action.
      aria-disabled={loading || undefined}
      onClick={(event) => {
        // Also stops a loading submit button from submitting again.
        if (loading) event.preventDefault();
        else onPress?.();
      }}
    >
      {content}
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
