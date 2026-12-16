import type { Insets } from 'react-native';

/**
 * hitSlop that grows a control's touch area to `minTarget` (44pt iOS, 48dp
 * Android) when its visual size is smaller. Undefined when already large
 * enough. Parents need at least this much free space around the control:
 * Android does not deliver touches outside the parent's bounds.
 */
export function hitSlopFor(
  minTarget: number,
  height: number,
  width?: number
): Insets | undefined {
  const vertical = Math.max(0, Math.ceil((minTarget - height) / 2));
  const horizontal =
    width === undefined ? 0 : Math.max(0, Math.ceil((minTarget - width) / 2));
  if (!vertical && !horizontal) return undefined;
  return {
    top: vertical,
    bottom: vertical,
    left: horizontal,
    right: horizontal,
  };
}
