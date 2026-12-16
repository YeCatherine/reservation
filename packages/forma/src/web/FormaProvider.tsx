import { useMemo, type HTMLAttributes, type ReactElement } from 'react';
import type { FormaProviderProps } from '../contracts';
import { FormaContext, themeAttributes } from './context';
import { cx } from './cx';

export type WebFormaProviderProps = FormaProviderProps &
  Omit<HTMLAttributes<HTMLDivElement>, 'children'>;

/**
 * Scopes Forma tokens to a brand and mode by setting data-forma-brand and
 * data-forma-theme on a wrapper element. Without `mode`, tokens.css follows
 * prefers-color-scheme.
 */
export function FormaProvider({
  brand,
  mode,
  children,
  className,
  ...rest
}: WebFormaProviderProps): ReactElement {
  const value = useMemo(() => ({ brand, mode }), [brand, mode]);
  return (
    <FormaContext.Provider value={value}>
      <div
        {...rest}
        {...themeAttributes(value)}
        className={cx('forma-root', className)}
      >
        {children}
      </div>
    </FormaContext.Provider>
  );
}
