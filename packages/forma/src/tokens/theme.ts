/**
 * Assembles the full token tree for one brand and mode, then resolves it to
 * flat entries that every emitter (CSS, JSON, native) is generated from.
 */
import * as p from '../../tokens/primitive';
import { component } from '../../tokens/component';
import {
  brandStyle,
  colors,
  type Brand,
  type Mode,
} from '../../tokens/semantic';
import { isLeaf, type Leaf, type TokenTree } from './leaf';

export function themeTree(brand: Brand, mode: Mode): TokenTree {
  const style = brandStyle[brand];
  return {
    color: colors[brand][mode],
    font: {
      body: style.font.body,
      heading: style.font.heading,
      mono: style.font.mono,
      native: style.font.native,
      size: p.fontSize,
      weight: p.fontWeight,
      lineHeight: p.lineHeight,
    },
    space: p.space,
    radius: style.radius,
    motion: {
      duration: style.motion.duration,
      durationFast: p.duration.fast,
      durationSlow: p.duration.slow,
      easing: p.easing.standard,
      easingEmphasized: p.easing.emphasized,
      easingExit: p.easing.exit,
    },
    elevation: p.elevation,
    target: p.target,
    component,
  };
}

export type Unit = 'px' | 'ms' | null;

export interface ResolvedToken {
  /** Dotted path, e.g. `component.button.primary.bg`. */
  path: string;
  /** Final value: hex/string, or a number for px, ms and unitless values. */
  value: string | number;
  unit: Unit;
  /** Path of the referenced token when the source was a reference. */
  ref: string | null;
}

function flatten(
  tree: TokenTree,
  prefix: string[] = [],
  out: Map<string, Leaf> = new Map()
): Map<string, Leaf> {
  for (const [key, node] of Object.entries(tree)) {
    const path = [...prefix, key];
    if (isLeaf(node)) out.set(path.join('.'), node);
    else flatten(node, path, out);
  }
  return out;
}

/** Resolves every leaf, following references, in source order. */
export function resolveTheme(brand: Brand, mode: Mode): ResolvedToken[] {
  const leaves = flatten(themeTree(brand, mode));

  const resolveLeaf = (
    path: string,
    seen: string[] = []
  ): Omit<ResolvedToken, 'path' | 'ref'> => {
    if (seen.includes(path)) {
      throw new Error(`Token reference cycle: ${[...seen, path].join(' -> ')}`);
    }
    const leaf = leaves.get(path);
    if (leaf === undefined) {
      throw new Error(
        `Unknown token "${path}" referenced from "${seen.at(-1) ?? '?'}" (${brand}/${mode})`
      );
    }
    if (typeof leaf === 'string' || typeof leaf === 'number') {
      return { value: leaf, unit: null };
    }
    if (leaf.kind === 'ref') return resolveLeaf(leaf.path, [...seen, path]);
    return { value: leaf.value, unit: leaf.kind };
  };

  return [...leaves.entries()].map(([path, leaf]) => ({
    path,
    ...resolveLeaf(path),
    ref: typeof leaf === 'object' && leaf.kind === 'ref' ? leaf.path : null,
  }));
}
