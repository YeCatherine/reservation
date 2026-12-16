import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { render, screen } from '@testing-library/react-native';
import { FormaProvider, type NativePlatform } from '../../src/native';
import type { Brand, Mode } from '../../src/contracts';

export const brands: Brand[] = ['reservation', 'pokedex', 'bookverse'];
export const modes: Mode[] = ['light', 'dark'];
export const platforms: NativePlatform[] = ['ios', 'android'];
/** Contract: iOS 44pt, Android 48dp. */
export const minTarget: Record<NativePlatform, number> = {
  ios: 44,
  android: 48,
  web: 44,
};

export const themes = brands.flatMap((brand) =>
  modes.flatMap((mode) =>
    platforms.map((platform) => ({ brand, mode, platform }))
  )
);

export function renderIn(
  ui: ReactElement,
  {
    brand = 'reservation',
    mode = 'light',
    platform = 'ios',
  }: { brand?: Brand; mode?: Mode; platform?: NativePlatform } = {}
) {
  return render(
    <FormaProvider brand={brand} mode={mode} platform={platform}>
      {ui}
    </FormaProvider>
  );
}

type Box = {
  width?: number;
  height?: number;
  minWidth?: number;
  minHeight?: number;
};

/**
 * Touch area of a host element: its visual size (height, or minHeight when
 * the control can grow) plus hitSlop on each side.
 */
export function touchArea(node: ReactTestInstance) {
  const style = StyleSheet.flatten(node.props.style) as Box;
  const slop = (node.props.hitSlop ?? {}) as {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
  };
  const h =
    (style.height ?? style.minHeight ?? 0) +
    (slop.top ?? 0) +
    (slop.bottom ?? 0);
  const w =
    style.width ?? style.minWidth
      ? (style.width ?? style.minWidth ?? 0) +
        (slop.left ?? 0) +
        (slop.right ?? 0)
      : undefined;
  return { height: h, width: w, style, slop };
}

/**
 * Font scaling rules for every text node: scaling allowed, no cap below 2x,
 * no fixed lineHeight (it clips scaled text).
 */
export function fontScalingViolations(root: ReactTestInstance): string[] {
  const out: string[] = [];
  for (const node of root.findAll(
    (n) => (n.type as unknown) === 'Text' || (n.type as unknown) === 'TextInput'
  )) {
    const style = StyleSheet.flatten(node.props.style) ?? {};
    const label = String(node.props.children);
    if (node.props.allowFontScaling === false)
      out.push(`${label}: allowFontScaling=false`);
    const cap = node.props.maxFontSizeMultiplier;
    if (cap !== undefined && cap !== null && cap !== 0 && cap < 2)
      out.push(`${label}: maxFontSizeMultiplier=${cap}`);
    if ('lineHeight' in style)
      out.push(`${label}: fixed lineHeight ${style.lineHeight}`);
  }
  return out;
}

/** Fixed heights on any ancestor of text clip it at large font sizes. */
export function fixedHeightAroundText(root: ReactTestInstance): string[] {
  const out: string[] = [];
  for (const text of root.findAll(
    (n) => (n.type as unknown) === 'Text' || (n.type as unknown) === 'TextInput'
  )) {
    // Starts at the node itself: a TextInput with a fixed height clips too.
    let node: ReactTestInstance | null = text;
    while (node) {
      if (typeof node.type === 'string') {
        const style = StyleSheet.flatten(node.props.style) as Box | undefined;
        if (style?.height !== undefined)
          out.push(
            `${String(text.props.children)} inside fixed height ${style.height}`
          );
      }
      node = node.parent;
    }
  }
  return out;
}

/** Host elements with an accessibilityRole, accessible or not (e.g. groups). */
export function byRole(role: string): ReactTestInstance[] {
  return screen.UNSAFE_root.findAll(
    (n) => typeof n.type === 'string' && n.props.accessibilityRole === role
  );
}
