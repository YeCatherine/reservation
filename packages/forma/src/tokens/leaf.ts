/**
 * Token leaves. A leaf is either a raw value (colour, string, unitless
 * number) or a tagged value that tells the emitters how to format it.
 */

/** A length: emitted as `<n>px` in CSS and as a plain number for native. */
export interface Px {
  readonly kind: 'px';
  readonly value: number;
}

/** A duration: emitted as `<n>ms` in CSS and as a plain number for native. */
export interface Ms {
  readonly kind: 'ms';
  readonly value: number;
}

/**
 * A reference to another token by dotted path. CSS keeps it as `var(...)` so
 * overrides cascade; JSON and native receive the resolved value.
 */
export interface Ref {
  readonly kind: 'ref';
  readonly path: string;
}

export type Leaf = string | number | Px | Ms | Ref;

export interface TokenTree {
  readonly [key: string]: Leaf | TokenTree;
}

export const px = (value: number): Px => ({ kind: 'px', value });
export const ms = (value: number): Ms => ({ kind: 'ms', value });
export const ref = (path: string): Ref => ({ kind: 'ref', path });

export function isLeaf(node: Leaf | TokenTree): node is Leaf {
  if (typeof node !== 'object' || node === null) return true;
  return 'kind' in node && typeof (node as { kind: unknown }).kind === 'string';
}
