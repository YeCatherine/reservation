import { afterEach, beforeEach, jest } from '@jest/globals';

// React warnings (act, keys, prop types) fail the test instead of scrolling by.
let errors: unknown[][] = [];
beforeEach(() => {
  errors = [];
  jest.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    errors.push(args);
  });
});
afterEach(() => {
  const found = errors;
  errors = [];
  if (found.length) {
    throw new Error(
      `console.error was called:\n${found.map((a) => a.map(String).join(' ')).join('\n')}`
    );
  }
});
