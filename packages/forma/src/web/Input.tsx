import type { InputHTMLAttributes, ReactElement } from 'react';
import type { InputProps } from '../contracts';
import { cx } from './cx';
import { FieldFrame } from './Field';
import { describedBy } from './fieldIds';
import { useFormaId } from './useFormaId';

export type WebInputProps = InputProps &
  Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'value' | 'defaultValue' | 'onChange' | 'type' | 'disabled'
  >;

export function Input({
  label,
  value,
  defaultValue,
  onChangeText,
  error,
  hint,
  disabled,
  type = 'text',
  className,
  id: idProp,
  ...rest
}: WebInputProps): ReactElement {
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
      <input
        {...rest}
        id={id}
        type={type}
        className="forma-input forma-focusable"
        value={value}
        defaultValue={defaultValue}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        onChange={(event) => onChangeText?.(event.target.value)}
      />
    </FieldFrame>
  );
}
