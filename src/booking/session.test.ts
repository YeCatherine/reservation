import { describe, expect, it } from 'vitest';
import { loadSession, saveSession, SESSION_KEY } from './session';

describe('session storage', () => {
  const store = () => {
    const data = new Map<string, string>();
    return {
      data,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
  };
  const user = {
    id: 'u',
    handle: 'client1',
    displayName: 'Client One',
    role: 'client' as const,
    timezone: 'America/Los_Angeles',
  };

  it('returns a saved session until it expires, then forgets it', () => {
    const s = store();
    saveSession({ token: 't', expiresAt: '2026-12-17T12:00:00Z', user }, s);
    expect(loadSession(s, new Date('2026-12-17T11:00:00Z'))?.token).toBe('t');
    expect(loadSession(s, new Date('2026-12-17T12:00:01Z'))).toBeNull();
    expect(s.data.has(SESSION_KEY)).toBe(false);
  });

  it('drops a damaged entry', () => {
    const s = store();
    s.setItem(SESSION_KEY, '{not json');
    expect(loadSession(s)).toBeNull();
    expect(s.data.has(SESSION_KEY)).toBe(false);
  });
});
