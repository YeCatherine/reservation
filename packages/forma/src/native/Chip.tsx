import type { ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import type { ChipProps } from '../contracts';
import { useFormaTheme } from './context';
import { targetHeight } from './target';
import { FormaText } from './Text';

/**
 * A toggle chip when `onPress` is given (announced as selected or not),
 * otherwise static text. `onRemove` adds a separate "Remove <label>"
 * button. Both buttons are at least the platform minimum (44pt / 48dp)
 * tall; the pill itself is drawn at the chip height.
 */
export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  onRemove,
}: ChipProps): ReactElement {
  const { theme } = useFormaTheme();
  const c = theme.component.chip;
  const content = (
    <>
      {icon && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {icon}
        </View>
      )}
      <FormaText variant="label" color={selected ? c.selectedFg : c.fg}>
        {label}
      </FormaText>
    </>
  );
  // Touch targets are real boxes, minTarget tall: the pill is drawn
  // c.height tall in the middle, and the space above and below is part of
  // each button (hitSlop past the chip's own bounds would never fire).
  const target = targetHeight(c.minTarget, c.height);
  const inset = (target - c.height) / 2;
  const row = {
    minHeight: target,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: theme.space['1'],
    paddingHorizontal: c.paddingX,
  };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        minHeight: target,
      }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: inset,
          bottom: inset,
          borderRadius: c.radius,
          borderWidth: 1,
          borderColor: selected ? c.selectedBorder : c.border,
          backgroundColor: selected ? c.selectedBg : c.bg,
        }}
      />
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected }}
          onPress={onPress}
          style={row}
        >
          {content}
        </Pressable>
      ) : (
        <View style={row}>{content}</View>
      )}
      {onRemove && (
        // A separate square next to the label: no slop, so it never
        // overlaps the toggle.
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${label}`}
          onPress={onRemove}
          style={{
            minWidth: target,
            minHeight: target,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <FormaText
            accessibilityElementsHidden
            importantForAccessibility="no"
            color={selected ? c.selectedFg : c.fg}
          >
            ×
          </FormaText>
        </Pressable>
      )}
    </View>
  );
}
