// @vitest-environment node
/** Server rendering (Next.js renders client components on the server too). */
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { fixtures, withProvider } from './fixtures';

describe('server rendering (review 13)', () => {
  it('runs without a DOM', () => {
    expect(typeof document).toBe('undefined');
  });

  for (const [name, Fixture] of Object.entries(fixtures)) {
    it(`${name} renders to a string`, () => {
      expect(() => renderToString(withProvider(<Fixture />))).not.toThrow();
    });
  }

  it('an initially open dialog renders nothing on the server (portal after mount)', () => {
    const html = renderToString(withProvider(fixtures.Dialog()));
    expect(html).not.toContain('role="dialog"');
  });
});
