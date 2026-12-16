// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Reservation } from '../../types';

const context = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  return {
    value: {
      availableSlots: [] as unknown[],
      setAvailableSlots: () => {},
      currentProvider: 'provider1',
    },
    listeners,
    /** Changes the provider context; subscribers re-render, as with a real context. */
    set(availableSlots: unknown[]) {
      this.value = { ...this.value, availableSlots };
      listeners.forEach((notify) => notify());
    },
  };
});
vi.mock('../Client/context/ProviderContext', async () => {
  const { useSyncExternalStore } = await import('react');
  const subscribe = (notify: () => void) => {
    context.listeners.add(notify);
    return () => context.listeners.delete(notify);
  };
  return {
    useProvider: () => useSyncExternalStore(subscribe, () => context.value),
  };
});
vi.mock('../../utils/providersService', () => ({
  deleteProviderAvailability: vi.fn(),
}));

import SubmittedSchedules from './SubmittedProviderSchedules';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const slot = {
  id: 'r1',
  clientId: '',
  providerId: 'provider1',
  date: '2026-06-12',
  status: 'available',
  slot: [{ start: '08:00', end: '15:00', timezone: 'America/Los_Angeles' }],
} as unknown as Reservation;

describe('SubmittedSchedules', () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it('shows the first schedule once one is added to an empty list', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    act(() => context.set([]));
    act(() => root.render(<SubmittedSchedules />));
    expect(host.textContent).toBe('');

    // Same component, now with a schedule: hooks must run in the same order.
    act(() => context.set([slot]));
    expect(host.textContent).toContain('Working Schedule');
    expect(host.querySelectorAll('li')).toHaveLength(1);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});
