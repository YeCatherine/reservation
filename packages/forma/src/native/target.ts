import type { Insets } from 'react-native';

/**
 * Height for a control that must itself be a full target: the visual
 * height, raised to the platform minimum. Prefer this to hitSlop where the
 * control sits in a row or at the edge of its parent, because touches
 * outside the parent never reach it.
 */
export function targetHeight(minTarget: number, height: number): number {
  return Math.max(minTarget, height);
}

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
