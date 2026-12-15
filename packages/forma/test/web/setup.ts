// Registers jest-dom matchers (and their types) on Vitest's expect.
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';

// Token tests run in Node; only wire DOM helpers when a DOM exists.
if (typeof window !== 'undefined') {
  const { cleanup } = await import('@testing-library/react');
  afterEach(() => cleanup());
  // jsdom has no canvas; axe-core probes it for icon fonts and copes with
  // null, so return null instead of letting jsdom print "Not implemented".
  HTMLCanvasElement.prototype.getContext = () => null;
}
