import type { ElementType, HTMLAttributes, ReactElement } from 'react';
import type { CardProps } from '../contracts';
import { cx } from './cx';

export type WebCardProps = CardProps &
  HTMLAttributes<HTMLElement> & {
    /** Element to render, e.g. "section", "article" or "li". */
    as?: ElementType;
  };

/** Surface container. `interactive` adds hover elevation for clickable cards. */
export function Card({
  as: Component = 'div',
  interactive = false,
  className,
  children,
  ...rest
}: WebCardProps): ReactElement {
  return (
    <Component
      {...rest}
      className={cx('forma-card', className)}
      data-interactive={interactive || undefined}
    >
      {children}
    </Component>
  );
}
