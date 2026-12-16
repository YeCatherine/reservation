import type { ReactNode, ReactElement } from 'react';

/** Label, control, hint and error wired together for assistive tech. */
export function FieldFrame({
  id,
  label,
  hint,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  className: string;
  children: ReactNode;
}): ReactElement {
  return (
    <div className={className} data-invalid={error ? true : undefined}>
      <label className="forma-field-label" htmlFor={id}>
        {label}
      </label>
      {children}
      {hint && (
        <p className="forma-field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="forma-field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
