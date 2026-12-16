import type { ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import type { CheckboxProps } from '../contracts';
import { useFormaTheme } from './context';
import { useControllable } from './hooks';
import { FormaText } from './Text';

/**
 * Checkbox row: the box and its label are one touch target at least the
 * platform minimum tall. `indeterminate` is announced as mixed.
 */
export function Checkbox({
  label,
  checked,
  defaultChecked = false,
  onCheckedChange,
  disabled = false,
  indeterminate = false,
}: CheckboxProps): ReactElement {
  const { theme } = useFormaTheme();
  const c = theme.component.checkbox;
  const [on, setOn] = useControllable(checked, defaultChecked, onCheckedChange);
  const filled = on || indeterminate;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{
        checked: indeterminate ? 'mixed' : on,
        disabled,
      }}
      disabled={disabled}
      onPress={() => setOn(!on)}
      style={{
        minHeight: c.minTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: c.gap,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width: c.size,
          height: c.size,
          borderRadius: c.radius,
          borderWidth: 2,
          borderColor: filled ? c.checkedBg : c.border,
          backgroundColor: filled ? c.checkedBg : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {filled && (
          <View
            testID="forma-checkbox-mark"
            style={
              indeterminate
                ? { width: c.size / 2, height: 2, backgroundColor: c.checkFg }
                : {
                    width: c.size / 2,
                    height: c.size / 4,
                    borderLeftWidth: 2,
                    borderBottomWidth: 2,
                    borderColor: c.checkFg,
                    transform: [{ rotate: '-45deg' }],
                  }
            }
          />
        )}
      </View>
      <FormaText style={{ flexShrink: 1 }}>{label}</FormaText>
    </Pressable>
  );
}
