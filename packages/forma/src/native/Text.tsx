import { forwardRef } from 'react';
import { Text, type TextProps } from 'react-native';
import { useFormaTheme } from './context';
import { fontWeight } from './style';

export type FormaTextVariant = 'body' | 'label' | 'caption' | 'heading';

export interface FormaTextProps extends TextProps {
  variant?: FormaTextVariant;
  color?: string;
  weight?: 'regular' | 'medium' | 'semibold' | 'bold';
}

/**
 * Text that follows the user's font size setting (Dynamic Type on iOS, font
 * scale on Android). No fixed lineHeight: a fixed one clips scaled text.
 */
export const FormaText = forwardRef<Text, FormaTextProps>(function FormaText(
  { variant = 'body', color, weight, style, ...rest },
  ref
) {
  const { theme } = useFormaTheme();
  const size = {
    body: theme.font.size.md,
    label: theme.font.size.sm,
    caption: theme.font.size.xs,
    heading: theme.font.size.xl,
  }[variant];
  const family =
    variant === 'heading' ? theme.font.native.heading : theme.font.native.body;
  return (
    <Text
      ref={ref}
      {...rest}
      allowFontScaling
      style={[
        {
          color: color ?? theme.color.text,
          fontSize: size,
          fontFamily: family,
          fontWeight: fontWeight(
            theme.font.weight[
              weight ?? (variant === 'heading' ? 'bold' : 'regular')
            ]
          ),
        },
        style,
      ]}
    />
  );
});
