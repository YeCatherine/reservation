import { createReservationClient, type User } from '@reservation/api/client';

/** The Reservation API (packages/api). Set at build time. */
export const RESERVATION_API_URL = (
  import.meta.env.VITE_RESERVATION_API_URL || 'http://127.0.0.1:5106'
).replace(/\/+$/, '');

export const api = createReservationClient(RESERVATION_API_URL);

export type Session = { token: string; expiresAt: string; user: User };

/**
 * The session lives in sessionStorage: it ends with the tab, and signing
 * out removes it (and the cached private data, see clearPrivateData).
 */
export const SESSION_KEY = 'reservation.session.v1';

export function loadSession(
  storage: Pick<Storage, 'getItem' | 'removeItem'> = sessionStorage,
  now = new Date()
): Session | null {
  const raw = storage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as Session;
    if (
      typeof session.token !== 'string' ||
      !session.user ||
      !(Date.parse(session.expiresAt) > now.getTime())
    ) {
      storage.removeItem(SESSION_KEY);
      return null;
    }
    return session;
  } catch {
    storage.removeItem(SESSION_KEY);
    return null;
  }
}

export function saveSession(
  session: Session,
  storage: Pick<Storage, 'setItem'> = sessionStorage
) {
  storage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(
  storage: Pick<Storage, 'removeItem'> = sessionStorage
) {
  storage.removeItem(SESSION_KEY);
}
