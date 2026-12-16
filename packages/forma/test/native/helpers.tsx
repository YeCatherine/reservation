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

/** Visual size from style: height (or minHeight when the box can grow). */
function visualBox(node: ReactTestInstance): { h: number; w: number } {
  const style = (StyleSheet.flatten(node.props.style) ?? {}) as Box;
  return {
    h: style.height ?? style.minHeight ?? 0,
    w: style.width ?? style.minWidth ?? 0,
  };
}

/** Nearest host (string-typed) ancestor. */
function hostParent(node: ReactTestInstance): ReactTestInstance | null {
  let cur = node.parent;
  while (cur && typeof cur.type !== 'string') cur = cur.parent;
  return cur;
}

/** Nearest host descendants (skipping composite components). */
function hostChildren(node: ReactTestInstance): ReactTestInstance[] {
  return node.children.flatMap((child) =>
    typeof child === 'string'
      ? []
      : typeof child.type === 'string'
        ? [child]
        : hostChildren(child)
  );
}

/**
 * Upper bound of the parent's box. React Native never delivers touches
 * outside the parent view, so hitSlop past it does not count. Without an
 * explicit size, a row is as tall as its tallest child and as wide as all
 * of them; a column is as tall as all of them and stretches across.
 */
function parentBounds(node: ReactTestInstance): { h: number; w: number } {
  const parent = hostParent(node);
  if (!parent) return { h: Infinity, w: Infinity };
  const style = (StyleSheet.flatten(parent.props.style) ?? {}) as Box & {
    flexDirection?: string;
  } & Record<string, unknown>;
  const kids = hostChildren(parent).map(visualBox);
  const row = style.flexDirection?.startsWith('row') ?? false;
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  // Padding is inside the parent's bounds, so slop may reach into it.
  const pad = (side: 'Top' | 'Bottom' | 'Left' | 'Right') => {
    const axis =
      side === 'Top' || side === 'Bottom' ? 'Vertical' : 'Horizontal';
    const v =
      style[`padding${side}`] ?? style[`padding${axis}`] ?? style.padding;
    return typeof v === 'number' ? v : 0;
  };
  return {
    h:
      style.height ??
      style.minHeight ??
      (row ? Math.max(0, ...kids.map((k) => k.h)) : sum(kids.map((k) => k.h))) +
        pad('Top') +
        pad('Bottom'),
    w:
      style.width ??
      style.minWidth ??
      (row ? sum(kids.map((k) => k.w)) + pad('Left') + pad('Right') : Infinity),
  };
}

/**
 * Touch area of a host element: its visual size (height, or minHeight when
 * the control can grow) plus hitSlop on each side, clamped to the parent's
 * box (touches outside the parent never reach the control).
 */
export function touchArea(node: ReactTestInstance) {
  const style = StyleSheet.flatten(node.props.style) as Box;
  const slop = (node.props.hitSlop ?? {}) as {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
  };
  const own = visualBox(node);
  const bounds = parentBounds(node);
  const h = Math.min(
    own.h + (slop.top ?? 0) + (slop.bottom ?? 0),
    Math.max(own.h, bounds.h)
  );
  const w =
    style.width ?? style.minWidth
      ? Math.min(
          own.w + (slop.left ?? 0) + (slop.right ?? 0),
          Math.max(own.w, bounds.w)
        )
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
