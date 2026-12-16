import { createReservationClient, type User } from '@reservation/api/client';

/** The Reservation API (packages/api). Set at build time. */
export const RESERVATION_API_URL = (
  import.meta.env.VITE_RESERVATION_API_URL || 'http://127.0.0.1:5106'
).replace(/\/+$/, '');

/**
 * The API client the booking and schedule screens use. A live binding:
 * configureApi (the booking remote, given the host's API URL at mount)
 * replaces it before anything renders.
 */
export let api = createReservationClient(RESERVATION_API_URL);
let apiUrl = RESERVATION_API_URL;

export function configureApi(baseUrl: string) {
  const url = baseUrl.replace(/\/+$/, '');
  if (url === apiUrl) return;
  apiUrl = url;
  api = createReservationClient(url);
}

export type Session = { token: string; expiresAt: string; user: User };

/**
 * The session lives in localStorage so the installed app reopens signed in
 * (offline too) until sign-out or expiry (12 h). Sign-out removes it with
 * the saved schedule (see clearPrivateData in ./offline).
 */
export const SESSION_KEY = 'reservation.session.v1';

export function loadSession(
  storage: Pick<Storage, 'getItem' | 'removeItem'> = localStorage,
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
  storage: Pick<Storage, 'setItem'> = localStorage
) {
  storage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(
  storage: Pick<Storage, 'removeItem'> = localStorage
) {
  storage.removeItem(SESSION_KEY);
}
