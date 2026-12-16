import type { SelectHTMLAttributes, ReactElement } from 'react';
import type { SelectProps } from '../contracts';
import { cx } from './cx';
import { FieldFrame } from './Field';
import { describedBy } from './fieldIds';
import { useFormaId } from './useFormaId';

export type WebSelectProps = SelectProps &
  Omit<
    SelectHTMLAttributes<HTMLSelectElement>,
    'value' | 'defaultValue' | 'onChange' | 'disabled'
  >;

/** A styled native select: keyboard, screen reader and mobile pickers for free. */
export function Select({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  error,
  hint,
  disabled,
  className,
  id: idProp,
  ...rest
}: WebSelectProps): ReactElement {
  const generated = useFormaId();
  const id = idProp ?? generated;
  return (
    <FieldFrame
      id={id}
      label={label}
      hint={hint}
      error={error}
      className={cx('forma-field', className)}
    >
      <select
        {...rest}
        id={id}
        className="forma-select forma-focusable"
        value={value}
        defaultValue={defaultValue}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        onChange={(event) => onValueChange?.(event.target.value)}
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>
    </FieldFrame>
  );
}
