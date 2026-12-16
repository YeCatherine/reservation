/**
 * Component layer: sizes and colour assignments per component, expressed as
 * references to semantic tokens so a brand or mode switch flows through.
 */
import { px, ref, type TokenTree } from '../src/tokens/leaf';

const control = {
  radius: ref('radius.control'),
  minTarget: ref('target.web'),
} as const;

export const component = {
  focus: {
    ringWidth: px(2),
    ringOffset: px(2),
    ringColor: ref('color.focusRing'),
  },
  button: {
    ...control,
    height: { sm: px(36), md: px(44), lg: px(52) },
    paddingX: { sm: ref('space.3'), md: ref('space.4'), lg: ref('space.6') },
    fontSize: {
      sm: ref('font.size.sm'),
      md: ref('font.size.md'),
      lg: ref('font.size.lg'),
    },
    fontWeight: ref('font.weight.semibold'),
    gap: ref('space.2'),
    primary: {
      bg: ref('color.accent'),
      bgHover: ref('color.accentHover'),
      fg: ref('color.textOnAccent'),
      border: ref('color.accent'),
    },
    secondary: {
      bg: ref('color.surface'),
      bgHover: ref('color.subtle'),
      fg: ref('color.text'),
      border: ref('color.borderStrong'),
    },
    ghost: {
      bg: 'transparent',
      bgHover: ref('color.subtle'),
      fg: ref('color.accentText'),
      border: 'transparent',
    },
    // Status fg on its subtle fill is a checked 4.5:1 pairing in both modes;
    // a solid danger fill would need its own on-colour.
    danger: {
      bg: ref('color.dangerSubtle'),
      bgHover: ref('color.dangerSubtle'),
      fg: ref('color.danger'),
      border: ref('color.danger'),
    },
  },
  iconButton: {
    ...control,
    size: { sm: px(36), md: px(44), lg: px(52) },
    iconSize: { sm: px(18), md: px(20), lg: px(24) },
  },
  input: {
    ...control,
    height: px(44),
    paddingX: ref('space.3'),
    bg: ref('color.surface'),
    fg: ref('color.text'),
    placeholder: ref('color.textMuted'),
    border: ref('color.borderStrong'),
    borderFocus: ref('color.focusRing'),
    borderError: ref('color.danger'),
    labelSize: ref('font.size.sm'),
    hintColor: ref('color.textMuted'),
    errorColor: ref('color.danger'),
  },
  select: {
    ...control,
    height: px(44),
    paddingX: ref('space.3'),
    optionHeight: px(44),
    bg: ref('color.surface'),
    fg: ref('color.text'),
    border: ref('color.borderStrong'),
    optionHoverBg: ref('color.subtle'),
    optionSelectedBg: ref('color.accentSubtle'),
  },
  checkbox: {
    minTarget: ref('target.web'),
    size: px(20),
    radius: px(4),
    border: ref('color.borderStrong'),
    checkedBg: ref('color.accent'),
    checkFg: ref('color.textOnAccent'),
    gap: ref('space.2'),
  },
  tabs: {
    height: px(44),
    gap: ref('space.4'),
    indicatorHeight: px(3),
    indicatorColor: ref('color.accent'),
    fg: ref('color.textMuted'),
    fgSelected: ref('color.text'),
  },
  chip: {
    minTarget: ref('target.web'),
    height: px(32),
    paddingX: ref('space.3'),
    radius: ref('radius.pill'),
    bg: ref('color.subtle'),
    fg: ref('color.text'),
    border: ref('color.border'),
    selectedBg: ref('color.accentSubtle'),
    selectedFg: ref('color.text'),
    selectedBorder: ref('color.accent'),
  },
  card: {
    padding: ref('space.4'),
    radius: ref('radius.card'),
    bg: ref('color.surface'),
    border: ref('color.border'),
    shadow: ref('elevation.1'),
    shadowHover: ref('elevation.2'),
  },
  dialog: {
    padding: ref('space.6'),
    radius: ref('radius.card'),
    maxWidth: px(560),
    bg: ref('color.surfaceRaised'),
    overlay: ref('color.overlay'),
    shadow: ref('elevation.3'),
    // Above common app chrome (MUI app bar 1100, drawer 1200, modal 1300).
    zIndex: 1400,
  },
  sheet: {
    padding: ref('space.4'),
    radius: ref('radius.card'),
    handleWidth: px(36),
    handleHeight: px(4),
    handleColor: ref('color.borderStrong'),
    bg: ref('color.surfaceRaised'),
  },
  toast: {
    padding: ref('space.4'),
    radius: ref('radius.control'),
    minWidth: px(280),
    maxWidth: px(420),
    bg: ref('color.surfaceRaised'),
    fg: ref('color.text'),
    border: ref('color.border'),
    shadow: ref('elevation.2'),
    zIndex: 1500,
  },
  progress: {
    height: px(8),
    radius: ref('radius.pill'),
    track: ref('color.subtle'),
    fill: ref('color.accent'),
  },
  skeleton: {
    radius: ref('radius.control'),
    base: ref('color.subtle'),
    highlight: ref('color.surface'),
  },
} as const satisfies TokenTree;
