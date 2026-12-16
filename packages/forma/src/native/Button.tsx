import type { ReactElement, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  View,
  type PressableProps,
} from 'react-native';
import type { ButtonProps, IconButtonProps } from '../contracts';
import { useFormaTheme } from './context';
import { hitSlopFor } from './target';
import { FormaText } from './Text';

type PressableRest = Omit<
  PressableProps,
  'children' | 'onPress' | 'disabled' | 'style' | 'hitSlop'
>;

export type NativeButtonProps = ButtonProps & PressableRest;

/**
 * Button. Visual heights come from component.button.height; hitSlop grows
 * the touch area to the platform minimum. Height is a minimum, so labels
 * wrap and grow with the user's font size instead of clipping.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  iconStart,
  iconEnd,
  onPress,
  children,
  ...rest
}: NativeButtonProps): ReactElement {
  const { theme } = useFormaTheme();
  const b = theme.component.button;
  const colors = b[variant];
  const height = b.height[size];
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={() => {
        if (!inactive) onPress?.();
      }}
      hitSlop={hitSlopFor(b.minTarget, height)}
      style={({ pressed }) => ({
        minHeight: height,
        paddingHorizontal: b.paddingX[size],
        borderRadius: b.radius,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: pressed && !inactive ? colors.bgHover : colors.bg,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: b.gap,
        // A loading button keeps full contrast (S08); only disabled dims.
        opacity: disabled ? 0.5 : 1,
      })}
    >
      {loading ? (
        <ActivityIndicator
          color={colors.fg}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
      ) : (
        iconStart && <Decorative>{iconStart}</Decorative>
      )}
      <FormaText
        color={colors.fg}
        weight="semibold"
        style={{
          fontSize: b.fontSize[size],
          textAlign: 'center',
          flexShrink: 1,
        }}
      >
        {children}
      </FormaText>
      {iconEnd && !loading && <Decorative>{iconEnd}</Decorative>}
    </Pressable>
  );
}

/** Icons next to a label are decorative: hidden from screen readers. */
function Decorative({ children }: { children: ReactNode }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {children}
    </View>
  );
}

export type NativeIconButtonProps = IconButtonProps & PressableRest;

/** Icon-only button; `label` is its accessible name. */
export function IconButton({
  label,
  icon,
  variant = 'ghost',
  size = 'md',
  disabled = false,
  onPress,
  ...rest
}: NativeIconButtonProps): ReactElement {
  const { theme } = useFormaTheme();
  const ib = theme.component.iconButton;
  const colors = theme.component.button[variant];
  const box = ib.size[size];
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={hitSlopFor(ib.minTarget, box, box)}
      style={({ pressed }) => ({
        // Minimums, not fixed sizes: a text glyph icon grows with font size.
        minWidth: box,
        minHeight: box,
        borderRadius: ib.radius,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: pressed && !disabled ? colors.bgHover : colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.5 : 1,
      })}
    >
      <Decorative>{icon}</Decorative>
    </Pressable>
  );
}
