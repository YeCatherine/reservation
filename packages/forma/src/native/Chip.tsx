import type { ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import type { ChipProps } from '../contracts';
import { useFormaTheme } from './context';
import { hitSlopFor } from './target';
import { FormaText } from './Text';

/**
 * A toggle chip when `onPress` is given (announced as selected or not),
 * otherwise static text. `onRemove` adds a separate "Remove <label>"
 * button. Both buttons reach the platform minimum through hitSlop.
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
  const row = {
    minHeight: c.height,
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
        borderRadius: c.radius,
        borderWidth: 1,
        borderColor: selected ? c.selectedBorder : c.border,
        backgroundColor: selected ? c.selectedBg : c.bg,
      }}
    >
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected }}
          onPress={onPress}
          hitSlop={hitSlopFor(c.minTarget, c.height)}
          style={row}
        >
          {content}
        </Pressable>
      ) : (
        <View style={row}>{content}</View>
      )}
      {onRemove && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${label}`}
          onPress={onRemove}
          hitSlop={hitSlopFor(c.minTarget, c.height, c.height)}
          style={{
            minWidth: c.height,
            minHeight: c.height,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <FormaText
            accessibilityElementsHidden
            importantForAccessibility="no"
            color={c.fg}
          >
            ×
          </FormaText>
        </Pressable>
      )}
    </View>
  );
}
