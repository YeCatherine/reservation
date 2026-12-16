import type { ReactElement } from 'react';
import { Pressable, View, type ViewProps } from 'react-native';
import type { CardProps } from '../contracts';
import { useFormaTheme } from './context';

export type NativeCardProps = CardProps &
  Omit<ViewProps, 'children'> & {
    /** Makes the whole card one button (needs an accessibilityLabel). */
    onPress?: () => void;
  };

/**
 * Surface container. With `onPress` the card is a single button at least
 * the platform minimum tall; give it an accessibilityLabel.
 */
export function Card({
  interactive = false,
  onPress,
  children,
  style,
  ...rest
}: NativeCardProps): ReactElement {
  const { theme, platform } = useFormaTheme();
  const c = theme.component.card;
  const base = {
    padding: c.padding,
    borderRadius: c.radius,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.bg,
  };
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        {...rest}
        onPress={onPress}
        style={({ pressed }) => [
          base,
          { minHeight: theme.target[platform] },
          pressed && interactive
            ? { borderColor: theme.color.borderStrong }
            : null,
          style,
        ]}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View {...rest} style={[base, style]}>
      {children}
    </View>
  );
}
