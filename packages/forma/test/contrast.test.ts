import { describe, expect, it } from 'vitest';
import { brands, colorRoles, colors, modes } from '../tokens/semantic';
import { contrastRatio, relativeLuminance } from '../src/tokens/contrast';
import { pairings } from '../src/tokens/pairings';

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
