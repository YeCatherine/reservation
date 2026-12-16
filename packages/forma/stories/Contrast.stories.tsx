import type { Meta, StoryObj } from '@storybook/react';
import { deriveComponentPairings } from '../src/tokens/componentPairings';
import { contrastRatio } from '../src/tokens/contrast';
import { colors, type Brand, type Mode } from '../tokens/semantic';

const meta: Meta = { title: 'Forma/Contrast' };
export default meta;

/** One row per (fg, bg) role pair, keeping the strictest threshold. */
function uniquePairs() {
  const byKey = new Map<
    string,
    { fg: string; bg: string; min: number; sources: string[] }
  >();
  for (const p of deriveComponentPairings()) {
    const key = `${p.fg}/${p.bg}`;
    const entry = byKey.get(key) ?? {
      fg: p.fg,
      bg: p.bg,
      min: p.min,
      sources: [],
    };
    entry.min = Math.max(entry.min, p.min);
    entry.sources.push(p.source);
    byKey.set(key, entry);
  }
  return [...byKey.values()];
}

function ContrastTable({ brand, mode }: { brand: Brand; mode: Mode }) {
  const theme = colors[brand][mode] as Record<string, string>;
  const rows = uniquePairs().map((pair) => ({
    ...pair,
    ratio: contrastRatio(theme[pair.fg], theme[pair.bg]),
  }));
  const failing = rows.filter((row) => row.ratio < row.min).length;
  return (
    <section>
      <p>
        {brand} / {mode}: {rows.length} colour pairs drawn by components,{' '}
        <strong>{failing === 0 ? 'all pass' : `${failing} failing`}</strong>.
        Pairs come from the component tokens (src/tokens/componentPairings.ts)
        and are also enforced by test/contrast.test.ts.
      </p>
      <table style={{ borderCollapse: 'collapse' }}>
        <caption style={{ textAlign: 'start' }}>
          Contrast of component colour pairs
        </caption>
        <thead>
          <tr>
            <th scope="col">Sample</th>
            <th scope="col">Foreground on background</th>
            <th scope="col">Ratio</th>
            <th scope="col">Needs</th>
            <th scope="col">Used by</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.fg}/${row.bg}`}>
              <td style={{ padding: 4 }}>
                <span
                  style={{
                    display: 'inline-block',
                    padding: '4px 8px',
                    background: theme[row.bg],
                    color: theme[row.fg],
                    border: `2px solid ${theme[row.fg]}`,
                  }}
                >
                  Aa
                </span>
              </td>
              <td style={{ padding: 4 }}>
                {row.fg} on {row.bg}
              </td>
              <td style={{ padding: 4 }}>{row.ratio.toFixed(2)}:1</td>
              <td style={{ padding: 4 }}>
                {row.min}:1 {row.ratio >= row.min ? 'pass' : 'FAIL'}
              </td>
              <td style={{ padding: 4, fontSize: 12 }}>
                {row.sources.slice(0, 2).join('; ')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/**
 * Live contrast report for the theme in the toolbar. The "Sample" cells
 * deliberately show non-text pairs (3:1 borders) as text, so the axe
 * colour-contrast rule is not meaningful on this story.
 */
export const Pairings: StoryObj = {
  render: (_args, context) => (
    <ContrastTable
      brand={(context.globals.formaBrand ?? 'reservation') as Brand}
      mode={(context.globals.formaMode ?? 'light') as Mode}
    />
  ),
};
