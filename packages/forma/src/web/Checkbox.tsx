import { useEffect, useRef, type ReactElement } from 'react';
import type { CheckboxProps } from '../contracts';
import { useFormaId } from './useFormaId';

/** Native checkbox; `indeterminate` maps to aria-checked="mixed". */
export function Checkbox({
  label,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  indeterminate = false,
}: CheckboxProps): ReactElement {
  const id = useFormaId();
  const ref = useRef<HTMLInputElement>(null);
  // The prop is the source of truth: a click clears the DOM flag, so
  // re-apply it after every render and in the change handler.
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  });
  return (
    <div className="forma-checkbox">
      <input
        ref={ref}
        id={id}
        type="checkbox"
        className="forma-checkbox-input forma-focusable"
        checked={checked}
        defaultChecked={defaultChecked}
        disabled={disabled}
        aria-checked={indeterminate ? 'mixed' : undefined}
        onChange={(event) => {
          event.target.indeterminate = indeterminate;
          onCheckedChange?.(event.target.checked);
        }}
      />
      <label className="forma-checkbox-label" htmlFor={id}>
        {label}
      </label>
    </div>
  );
}
