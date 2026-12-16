/** React 17 has no useId; Forma falls back to a per-instance counter (review 10). */
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.doUnmock('react');
  vi.resetModules();
});

describe('useFormaId without React.useId', () => {
  it('gives unique ids that are stable across re-renders', async () => {
    vi.doMock('react', async () => {
      const actual = await vi.importActual<typeof import('react')>('react');
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { useId, ...withoutUseId } = actual;
      return { ...withoutUseId, default: withoutUseId };
    });
    const { useFormaId } = await import('../../src/web/useFormaId');
    function Probe({ label }: { label: string }) {
      const id = useFormaId();
      return <span data-testid={label}>{id}</span>;
    }
    const { rerender } = render(
      <>
        <Probe label="a" />
        <Probe label="b" />
      </>
    );
    const a = screen.getByTestId('a').textContent;
    const b = screen.getByTestId('b').textContent;
    expect(a).toMatch(/^forma-\d+$/);
    expect(b).toMatch(/^forma-\d+$/);
    expect(a).not.toBe(b);
    rerender(
      <>
        <Probe label="a" />
        <Probe label="b" />
      </>
    );
    expect(screen.getByTestId('a').textContent).toBe(a);
  });
});
