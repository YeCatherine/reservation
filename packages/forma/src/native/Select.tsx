import { useId, useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import type { SelectProps } from '../contracts';
import { useFormaTheme } from './context';
import { Dialog } from './Dialog';
import { Field } from './Field';
import { fieldHint, useControllable } from './hooks';
import { hitSlopFor } from './target';
import { FormaText } from './Text';

/**
 * Select: a button that shows the current choice and opens a sheet of radio
 * options. The button announces its label, value and any error.
 */
export function Select({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  error,
  hint,
  disabled = false,
}: SelectProps): ReactElement {
  const { theme } = useFormaTheme();
  const t = theme.component.select;
  const labelId = useId();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useControllable(
    value,
    defaultValue,
    onValueChange as ((next: string | undefined) => void) | undefined
  );
  const chosen = options.find((option) => option.value === current);
  return (
    <Field label={label} labelId={labelId} hint={hint} error={error}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: chosen?.label ?? 'Not selected' }}
        accessibilityHint={fieldHint(hint, error)}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        hitSlop={hitSlopFor(t.minTarget, t.height)}
        style={{
          minHeight: t.height,
          paddingHorizontal: t.paddingX,
          borderRadius: t.radius,
          borderWidth: error ? 2 : 1,
          borderColor: error ? theme.component.input.borderError : t.border,
          backgroundColor: t.bg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: theme.space['2'],
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <FormaText
          color={chosen ? t.fg : theme.color.textMuted}
          style={{ flexShrink: 1 }}
        >
          {chosen?.label ?? 'Select…'}
        </FormaText>
        <FormaText
          color={t.fg}
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          ▾
        </FormaText>
      </Pressable>
      <Dialog open={open} onOpenChange={setOpen} title={label} variant="sheet">
        <View accessibilityRole="radiogroup" accessibilityLabel={label}>
          {options.map((option) => {
            const isChosen = option.value === current;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{
                  checked: isChosen,
                  disabled: !!option.disabled,
                }}
                disabled={option.disabled}
                onPress={() => {
                  setCurrent(option.value);
                  setOpen(false);
                }}
                hitSlop={hitSlopFor(t.minTarget, t.optionHeight)}
                style={{
                  minHeight: t.optionHeight,
                  paddingHorizontal: t.paddingX,
                  justifyContent: 'center',
                  borderRadius: t.radius,
                  backgroundColor: isChosen
                    ? t.optionSelectedBg
                    : 'transparent',
                  opacity: option.disabled ? 0.5 : 1,
                }}
              >
                <FormaText
                  color={t.fg}
                  weight={isChosen ? 'semibold' : 'regular'}
                >
                  {option.label}
                </FormaText>
              </Pressable>
            );
          })}
        </View>
      </Dialog>
    </Field>
  );
}
