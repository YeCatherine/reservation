import { afterEach, describe, expect, it, vi } from 'vitest';
import { isMockApiEnabled } from './enabled';

describe('isMockApiEnabled', () => {
  it('is on for the Vite dev server', () => {
    expect(isMockApiEnabled({ DEV: true })).toBe(true);
  });

  it('is off for production builds unless explicitly requested', () => {
    expect(isMockApiEnabled({ DEV: false })).toBe(false);
    expect(isMockApiEnabled({ DEV: false, VITE_USE_MOCK_API: 'false' })).toBe(
      false
    );
    expect(isMockApiEnabled({ DEV: false, VITE_USE_MOCK_API: '' })).toBe(false);
  });

  it('can be turned on for production builds with VITE_USE_MOCK_API=true', () => {
    expect(isMockApiEnabled({ DEV: false, VITE_USE_MOCK_API: 'true' })).toBe(
      true
    );
  });
});

describe('mockApiEnabled (module constant)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    { DEV: true, flag: '', expected: true },
    { DEV: false, flag: 'true', expected: true },
    { DEV: false, flag: 'false', expected: false },
    { DEV: false, flag: '', expected: false },
  ])(
    'is $expected when DEV=$DEV and VITE_USE_MOCK_API="$flag"',
    async ({ DEV, flag, expected }) => {
      vi.stubEnv('DEV', DEV);
      vi.stubEnv('VITE_USE_MOCK_API', flag);
      const { mockApiEnabled } = await import('./enabled');
      expect(mockApiEnabled).toBe(expected);
      expect(mockApiEnabled).toBe(
        isMockApiEnabled({ DEV, VITE_USE_MOCK_API: flag })
      );
    }
  );
});
