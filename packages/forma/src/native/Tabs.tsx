import type { ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import type { TabsProps } from '../contracts';
import { useFormaTheme } from './context';
import { useControllable } from './hooks';
import { hitSlopFor } from './target';
import { FormaText } from './Text';

/**
 * Tab list with selected and disabled states announced. Screen reader users
 * move between tabs by swiping; there is no roving keyboard focus on native.
 */
export function Tabs({
  label,
  items,
  value,
  defaultValue,
  onValueChange,
  children,
}: TabsProps): ReactElement {
  const { theme, platform } = useFormaTheme();
  const t = theme.component.tabs;
  const enabled = items.filter((item) => !item.disabled);
  const [requested, setSelected] = useControllable(
    value,
    defaultValue,
    onValueChange as ((id: string | undefined) => void) | undefined
  );
  // Same fallback as web: an unknown or disabled choice selects the first
  // enabled tab so one tab is always selected.
  const selected = enabled.some((item) => item.id === requested)
    ? (requested as string)
    : enabled[0]?.id ?? '';
  return (
    <View>
      <View
        accessibilityRole="tablist"
        accessibilityLabel={label}
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          columnGap: t.gap,
          borderBottomWidth: 1,
          borderBottomColor: theme.color.border,
        }}
      >
        {items.map((item) => {
          const isSelected = item.id === selected;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{
                selected: isSelected,
                disabled: !!item.disabled,
              }}
              disabled={item.disabled}
              onPress={() => setSelected(item.id)}
              hitSlop={hitSlopFor(theme.target[platform], t.height)}
              style={{
                minHeight: t.height,
                justifyContent: 'center',
                borderBottomWidth: t.indicatorHeight,
                borderBottomColor: isSelected
                  ? t.indicatorColor
                  : 'transparent',
                opacity: item.disabled ? 0.5 : 1,
              }}
            >
              <FormaText
                weight={isSelected ? 'semibold' : 'regular'}
                color={isSelected ? t.fgSelected : t.fg}
              >
                {item.label}
              </FormaText>
            </Pressable>
          );
        })}
      </View>
      <View>{children(selected)}</View>
    </View>
  );
}
