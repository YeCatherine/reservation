import { describe, expect, it } from 'vitest';
import { brands, colorRoles, colors, modes } from '../tokens/semantic';
import { contrastRatio, relativeLuminance } from '../src/tokens/contrast';
import { pairings } from '../src/tokens/pairings';
import {
  colourComponentTokens,
  componentPairings,
  decorativeComponentColors,
  deriveComponentPairings,
  TEXT,
} from '../src/tokens/componentPairings';

describe('contrast maths', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBe(1);
    expect(relativeLuminance('#FFFFFF')).toBe(1);
    // #767676 on white is the well-known 4.54:1 grey.
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2);
    expect(() => contrastRatio('rgba(0,0,0,0.5)', '#FFFFFF')).toThrow();
  });
});

const cases = brands.flatMap((brand) =>
  modes.flatMap((mode) =>
    pairings.map((pairing) => ({
      brand,
      mode,
      ...pairing,
      fgColor: colors[brand][mode][pairing.fg],
      bgColor: colors[brand][mode][pairing.bg],
    }))
  )
);

describe('declared colour pairings meet the contract', () => {
  it('checks every required pairing for every brand and mode', () => {
    // 12 text pairings + 4 non-text pairings + text on 6 subtle fills.
    expect(pairings).toHaveLength(22);
    expect(cases).toHaveLength(22 * 6);
  });

  it.each(cases)(
    '$brand/$mode $fg on $bg >= $min:1',
    ({ fgColor, bgColor, min }) => {
      expect(contrastRatio(fgColor, bgColor)).toBeGreaterThanOrEqual(min);
    }
  );

  it.each(brands.flatMap((brand) => modes.map((mode) => ({ brand, mode }))))(
    '$brand/$mode defines every role, opaque except the overlay',
    ({ brand, mode }) => {
      const theme = colors[brand][mode];
      expect(Object.keys(theme).sort()).toEqual([...colorRoles].sort());
      for (const role of colorRoles) {
        if (role === 'overlay') expect(theme[role]).toMatch(/^rgba\(/);
        else expect(theme[role], role).toMatch(/^#[0-9A-F]{6}$/);
      }
    }
  );
});

describe('brand art direction', () => {
  it('keeps the signature accents', () => {
    expect(colors.reservation.light.accent).toBe('#244BFF');
    expect(colors.pokedex.dark.accent).toBe('#D4FF24');
    expect(colors.bookverse.light.accent).toBe('#741529');
  });

  it('puts charcoal text on the pokedex lime fill', () => {
    expect(colors.pokedex.dark.textOnAccent).toBe('#0D0D0C');
  });
});

describe('pairings derived from component tokens (QA-2)', () => {
  const derived = deriveComponentPairings();

  it('covers every colour-valued component token or marks it decorative', () => {
    const named = new Set(
      componentPairings.flatMap((p) =>
        typeof p.bg === 'string' ? [p.fg, p.bg] : [p.fg]
      )
    );
    const uncovered = colourComponentTokens().filter(
      (path) => !named.has(path) && !(path in decorativeComponentColors)
    );
    expect(uncovered).toEqual([]);
    // Decorative entries must be real tokens, not stale names.
    const all = new Set(colourComponentTokens());
    expect(
      Object.keys(decorativeComponentColors).filter((p) => !all.has(p))
    ).toEqual([]);
  });

  it('includes the containers and hover fills QA-2 found missing', () => {
    const pairs = new Set(derived.map((p) => `${p.fg}/${p.bg}`));
    expect(pairs).toContain('borderStrong/surfaceRaised'); // sheet handle
    expect(pairs).toContain('accentText/subtle'); // ghost button hover
    expect(pairs).toContain('accentText/surfaceRaised'); // dialog links
  });

  it('expands a transparent background to every container', () => {
    const ghost = deriveComponentPairings([
      {
        fg: 'button.ghost.fg',
        bg: 'button.ghost.bg',
        min: TEXT,
        why: 'test',
      },
    ]);
    expect(ghost.map((p) => p.bg)).toEqual([
      'canvas',
      'surface',
      'surfaceRaised',
    ]);
  });

  const derivedCases = brands.flatMap((brand) =>
    modes.flatMap((mode) =>
      derived.map((pairing) => ({
        brand,
        mode,
        ...pairing,
        ratio: contrastRatio(
          colors[brand][mode][pairing.fg],
          colors[brand][mode][pairing.bg]
        ),
      }))
    )
  );

  it.each(derivedCases)(
    '$brand/$mode $fg on $bg >= $min:1 — $source',
    ({ ratio, min }) => {
      expect(ratio).toBeGreaterThanOrEqual(min);
    }
  );
});
