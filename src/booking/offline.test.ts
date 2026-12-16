import { describe, expect, it } from 'vitest';
import {
  clearPrivateData,
  forgetPrivate,
  PRIVATE_PREFIX,
  recall,
  remember,
} from './offline';

function store() {
  const data = new Map<string, string>();
  return {
    data,
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe('offline schedule copy', () => {
  it('returns what was saved for that user, with when', () => {
    const s = store();
    remember(
      s,
      'u1',
      'bookings',
      [{ id: 'b' }],
      new Date('2026-12-16T10:00:00Z')
    );
    expect(recall(s, 'u1', 'bookings')).toEqual({
      savedAt: '2026-12-16T10:00:00.000Z',
      value: [{ id: 'b' }],
    });
    expect(recall(s, 'u2', 'bookings')).toBeNull();
  });

  it('survives a full storage and a damaged entry', () => {
    const s = store();
    s.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    expect(() => remember(s, 'u1', 'k', 1)).not.toThrow();
    s.data.set(`${PRIVATE_PREFIX}u1.k`, '{broken');
    expect(recall(s, 'u1', 'k')).toBeNull();
  });

  it('forgets every private entry and nothing else', () => {
    const s = store();
    remember(s, 'u1', 'a', 1);
    remember(s, 'u2', 'b', 2);
    s.setItem('theme', 'dark');
    expect(forgetPrivate(s)).toBe(2);
    expect([...s.data.keys()]).toEqual(['theme']);
  });

  it('on sign-out also deletes private caches, keeping the app shell', async () => {
    const s = store();
    remember(s, 'u1', 'a', 1);
    const names = new Set(['reservation-shell-v1', 'reservation-private-v1']);
    await clearPrivateData(s, {
      keys: async () => [...names],
      delete: async (n: string) => names.delete(n),
    });
    expect(s.data.size).toBe(0);
    expect([...names]).toEqual(['reservation-shell-v1']);
  });
});
