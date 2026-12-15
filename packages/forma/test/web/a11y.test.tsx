import { render } from '@testing-library/react';
import { describe, it } from 'vitest';
import { brands, modes } from '../../tokens/semantic';
import { expectNoAxeViolations } from './axe';
import { fixtures, withProvider } from './fixtures';

describe('axe: 0 violations per component fixture', () => {
  for (const [name, Fixture] of Object.entries(fixtures)) {
    it(name, async () => {
      render(withProvider(<Fixture />));
      await expectNoAxeViolations();
    });
  }
});

describe('axe: every brand × mode wraps cleanly', () => {
  for (const brand of brands) {
    for (const mode of modes) {
      it(`${brand}/${mode}`, async () => {
        const { Button: B, Tabs: T, Dialog: D } = fixtures;
        render(
          withProvider(
            <>
              <B />
              <T />
              <D />
            </>,
            brand,
            mode
          )
        );
        await expectNoAxeViolations();
      });
    }
  }
});
