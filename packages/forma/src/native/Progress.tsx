import type { ReactElement } from 'react';
import { ActivityIndicator, View, type DimensionValue } from 'react-native';
import type { ProgressProps, SkeletonProps } from '../contracts';
import { useFormaTheme } from './context';

/**
 * Progress bar announced as progressbar with its label. Without `value` it
 * is indeterminate: busy, no value, and a system spinner instead of a fill.
 */
export function Progress({
  value,
  max = 100,
  label,
}: ProgressProps): ReactElement {
  const { theme } = useFormaTheme();
  const p = theme.component.progress;
  const determinate = value !== undefined;
  const now = determinate ? Math.min(Math.max(value, 0), max) : undefined;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={determinate ? { min: 0, max, now } : undefined}
      accessibilityState={{ busy: !determinate }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.space['2'],
      }}
    >
      <View
        style={{
          flex: 1,
          height: p.height,
          borderRadius: p.radius,
          backgroundColor: p.track,
          overflow: 'hidden',
        }}
      >
        {determinate && (
          <View
            testID="forma-progress-fill"
            style={{
              width: `${(now! / max) * 100}%`,
              height: '100%',
              backgroundColor: p.fill,
            }}
          />
        )}
      </View>
      {!determinate && <ActivityIndicator size="small" color={p.fill} />}
    </View>
  );
}

/** Decorative placeholder, hidden from screen readers. */
export function Skeleton({
  width = '100%',
  height = 16,
  radius,
}: SkeletonProps): ReactElement {
  const { theme } = useFormaTheme();
  const s = theme.component.skeleton;
  return (
    <View
      testID="forma-skeleton"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: width as DimensionValue,
        height: height as DimensionValue,
        borderRadius: typeof radius === 'number' ? radius : s.radius,
        backgroundColor: s.base,
      }}
    />
  );
}
