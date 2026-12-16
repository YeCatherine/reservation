import { useId, useState, type ReactElement } from 'react';
import {
  TextInput,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';
import type { InputProps } from '../contracts';
import { useFormaTheme } from './context';
import { Field } from './Field';
import { fieldHint } from './hooks';
import { targetHeight } from './target';

type Kind = NonNullable<InputProps['type']>;

const keyboard: Record<Kind, KeyboardTypeOptions> = {
  text: 'default',
  email: 'email-address',
  password: 'default',
  search: 'default',
  tel: 'phone-pad',
  url: 'url',
  number: 'numeric',
  // No date keyboard on native: text entry (e.g. 2026-06-10); use a picker
  // from your app for richer input.
  date: 'numbers-and-punctuation',
  time: 'numbers-and-punctuation',
  'datetime-local': 'numbers-and-punctuation',
};

export type NativeInputProps = InputProps &
  Omit<
    TextInputProps,
    'value' | 'defaultValue' | 'onChangeText' | 'editable' | 'style'
  >;

/** Labelled text field; the error is announced and exposed as its hint. */
export function Input({
  label,
  value,
  defaultValue,
  onChangeText,
  error,
  hint,
  disabled = false,
  type = 'text',
  ...rest
}: NativeInputProps): ReactElement {
  const { theme } = useFormaTheme();
  const t = theme.component.input;
  const labelId = useId();
  const [focused, setFocused] = useState(false);
  const plain = type === 'email' || type === 'url' || type === 'password';
  return (
    <Field label={label} labelId={labelId} hint={hint} error={error}>
      <TextInput
        autoCapitalize={plain ? 'none' : undefined}
        autoCorrect={plain ? false : undefined}
        returnKeyType={type === 'search' ? 'search' : undefined}
        {...rest}
        accessibilityLabel={label}
        accessibilityLabelledBy={labelId}
        accessibilityHint={fieldHint(hint, error)}
        accessibilityState={{ disabled }}
        editable={!disabled}
        value={value}
        defaultValue={defaultValue}
        onChangeText={onChangeText}
        keyboardType={keyboard[type]}
        secureTextEntry={type === 'password'}
        allowFontScaling
        placeholderTextColor={t.placeholder}
        onFocus={(event) => {
          setFocused(true);
          rest.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          rest.onBlur?.(event);
        }}
        style={{
          minHeight: targetHeight(t.minTarget, t.height),
          paddingHorizontal: t.paddingX,
          borderRadius: t.radius,
          borderWidth: focused || error ? 2 : 1,
          borderColor: error
            ? t.borderError
            : focused
              ? t.borderFocus
              : t.border,
          backgroundColor: t.bg,
          color: t.fg,
          fontSize: theme.font.size.md,
          fontFamily: theme.font.native.body,
          opacity: disabled ? 0.5 : 1,
        }}
      />
    </Field>
  );
}
