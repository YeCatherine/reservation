/**
 * Contrast pairings derived from how the components draw: every colour a
 * component token assigns is paired with whatever it is drawn on. Paths are
 * component token paths (resolved to semantic colour roles through the
 * component layer) or `color.<role>` for the containers a component may sit
 * on. test/contrast.test.ts proves every colour-valued component token
 * appears here or in `decorativeComponentColors`.
 */
import { component } from '../../tokens/component';
import type { ColorRole } from '../../tokens/semantic';
import { isLeaf, type Leaf, type TokenTree } from './leaf';
import type { Pairing } from './pairings';

export const TEXT = 4.5;
export const NON_TEXT = 3;

/** Backgrounds a component can be placed on (page, card, dialog/sheet/toast). */
export const containers = [
  'color.canvas',
  'color.surface',
  'color.surfaceRaised',
] as const;

export interface ComponentPairing {
  /** What is drawn: a component token path or `color.<role>`. */
  fg: string;
  /** What it is drawn on; `containers` expands to every container. */
  bg: string | typeof containers;
  min: number;
  why: string;
}

/** Colour tokens that carry no information and need no contrast. */
export const decorativeComponentColors: Record<string, string> = {
  'chip.border': 'chip fill and label already identify the chip',
  'card.border': 'card edge is decorative; content carries meaning',
  'toast.border': 'toast edge is decorative; the tone edge is checked',
  'dialog.overlay': 'scrim behind a modal',
  'skeleton.base': 'aria-hidden placeholder',
  'skeleton.highlight': 'aria-hidden placeholder',
};

const variants = ['primary', 'secondary', 'ghost', 'danger'] as const;

export const componentPairings: ComponentPairing[] = [
  ...variants.flatMap((v): ComponentPairing[] => [
    { fg: `button.${v}.fg`, bg: `button.${v}.bg`, min: TEXT, why: 'label' },
    {
      fg: `button.${v}.fg`,
      bg: `button.${v}.bgHover`,
      min: TEXT,
      why: 'label while hovered',
    },
    {
      fg: `button.${v}.border`,
      bg: containers,
      min: NON_TEXT,
      why: 'control boundary',
    },
  ]),
  {
    fg: 'input.fg',
    bg: 'input.bg',
    min: TEXT,
    why: 'typed value',
  },
  {
    fg: 'input.placeholder',
    bg: 'input.bg',
    min: TEXT,
    why: 'placeholder text',
  },
  {
    fg: 'input.border',
    bg: containers,
    min: NON_TEXT,
    why: 'field boundary',
  },
  {
    fg: 'input.borderFocus',
    bg: 'input.bg',
    min: NON_TEXT,
    why: 'focused field boundary',
  },
  {
    fg: 'input.borderError',
    bg: containers,
    min: NON_TEXT,
    why: 'invalid field boundary',
  },
  { fg: 'input.hintColor', bg: containers, min: TEXT, why: 'hint text' },
  { fg: 'input.errorColor', bg: containers, min: TEXT, why: 'error text' },
  { fg: 'select.fg', bg: 'select.bg', min: TEXT, why: 'selected value' },
  {
    fg: 'select.fg',
    bg: 'select.optionHoverBg',
    min: TEXT,
    why: 'hovered option',
  },
  {
    fg: 'select.fg',
    bg: 'select.optionSelectedBg',
    min: TEXT,
    why: 'selected option',
  },
  {
    fg: 'select.border',
    bg: containers,
    min: NON_TEXT,
    why: 'field boundary',
  },
  {
    fg: 'checkbox.border',
    bg: containers,
    min: NON_TEXT,
    why: 'unchecked box',
  },
  {
    fg: 'checkbox.checkedBg',
    bg: containers,
    min: NON_TEXT,
    why: 'checked box',
  },
  {
    fg: 'checkbox.checkFg',
    bg: 'checkbox.checkedBg',
    min: NON_TEXT,
    why: 'check mark',
  },
  { fg: 'tabs.fg', bg: containers, min: TEXT, why: 'unselected tab label' },
  {
    fg: 'tabs.fgSelected',
    bg: containers,
    min: TEXT,
    why: 'selected tab label',
  },
  {
    fg: 'tabs.indicatorColor',
    bg: containers,
    min: NON_TEXT,
    why: 'selected tab indicator',
  },
  { fg: 'chip.fg', bg: 'chip.bg', min: TEXT, why: 'chip label' },
  {
    fg: 'chip.selectedFg',
    bg: 'chip.selectedBg',
    min: TEXT,
    why: 'selected chip label',
  },
  {
    fg: 'chip.selectedBorder',
    bg: containers,
    min: NON_TEXT,
    why: 'selected chip boundary',
  },
  ...['color.text', 'color.textMuted', 'color.accentText'].flatMap(
    (fg): ComponentPairing[] => [
      { fg, bg: 'card.bg', min: TEXT, why: 'card content' },
      { fg, bg: 'dialog.bg', min: TEXT, why: 'dialog content' },
      { fg, bg: 'sheet.bg', min: TEXT, why: 'sheet content' },
      { fg, bg: 'toast.bg', min: TEXT, why: 'toast content and action' },
    ]
  ),
  {
    fg: 'sheet.handleColor',
    bg: 'sheet.bg',
    min: NON_TEXT,
    why: 'drag handle',
  },
  { fg: 'toast.fg', bg: 'toast.bg', min: TEXT, why: 'toast title' },
  ...['info', 'success', 'warning', 'danger'].map(
    (tone): ComponentPairing => ({
      fg: `color.${tone}`,
      bg: 'toast.bg',
      min: NON_TEXT,
      why: `${tone} toast edge`,
    })
  ),
  {
    fg: 'progress.fill',
    bg: 'progress.track',
    min: NON_TEXT,
    why: 'progress fill against its track',
  },
  {
    fg: 'progress.fill',
    bg: containers,
    min: NON_TEXT,
    why: 'progress fill near 0%',
  },
  {
    fg: 'focus.ringColor',
    bg: containers,
    min: NON_TEXT,
    why: 'focus ring',
  },
];

function lookup(path: string): Leaf {
  let node: Leaf | TokenTree = component as unknown as TokenTree;
  for (const key of path.split('.')) {
    if (isLeaf(node) || !(key in node)) {
      throw new Error(`Unknown component token ${path}`);
    }
    node = node[key];
  }
  if (!isLeaf(node)) throw new Error(`${path} is not a token`);
  return node;
}

/** Colour role a path paints with, or 'transparent'. */
export function roleOf(path: string): ColorRole | 'transparent' {
  if (path.startsWith('color.')) return path.slice(6) as ColorRole;
  const leaf = lookup(path);
  if (leaf === 'transparent') return 'transparent';
  if (typeof leaf === 'object' && leaf.kind === 'ref') {
    if (!leaf.path.startsWith('color.')) {
      throw new Error(`${path} refers to ${leaf.path}, not a colour`);
    }
    return leaf.path.slice(6) as ColorRole;
  }
  throw new Error(`${path} is not a colour reference`);
}

const containerRoles = containers.map((c) => c.slice(6) as ColorRole);

/**
 * Expands component pairings into role pairings. A transparent background
 * means "whatever container it sits on"; a transparent foreground draws
 * nothing and is skipped.
 */
export function deriveComponentPairings(
  list: ComponentPairing[] = componentPairings
): Array<Pairing & { source: string }> {
  return list.flatMap((pairing) => {
    const fg = roleOf(pairing.fg);
    if (fg === 'transparent') return [];
    const bgs =
      typeof pairing.bg === 'string' ? [roleOf(pairing.bg)] : containerRoles;
    return bgs.flatMap((bg) =>
      (bg === 'transparent' ? containerRoles : [bg]).map((role) => ({
        fg,
        bg: role,
        min: pairing.min,
        source: `${pairing.fg} on ${
          typeof pairing.bg === 'string' ? pairing.bg : 'containers'
        } (${pairing.why})`,
      }))
    );
  });
}

/** Component token paths whose value is a colour reference or transparent. */
export function colourComponentTokens(): string[] {
  const out: string[] = [];
  const walk = (node: TokenTree, prefix: string) => {
    for (const [key, value] of Object.entries(node)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (isLeaf(value)) {
        const isColour =
          value === 'transparent' ||
          (typeof value === 'object' &&
            value.kind === 'ref' &&
            value.path.startsWith('color.'));
        if (isColour) out.push(path);
      } else walk(value, path);
    }
  };
  walk(component as unknown as TokenTree, '');
  return out;
}
