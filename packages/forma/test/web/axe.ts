import axe from 'axe-core';
import { expect } from 'vitest';

/**
 * Runs axe-core on a rendered tree and fails with a readable list of
 * violations. color-contrast needs real layout, which jsdom lacks; colour
 * pairs are proven separately by the token contrast tests.
 */
export async function expectNoAxeViolations(root: Element = document.body) {
  const results = await axe.run(root, {
    rules: { 'color-contrast': { enabled: false } },
  });
  const summary = results.violations.map(
    (violation) =>
      `${violation.id}: ${violation.help} (${violation.nodes
        .map((node) => node.target.join(' '))
        .join(', ')})`
  );
  expect(summary).toEqual([]);
}
