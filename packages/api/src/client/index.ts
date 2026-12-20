/**
 * A typed client for the Reservation API: paths, parameters, bodies and
 * responses are checked against the OpenAPI contract at compile time.
 *
 *   const api = createReservationClient('http://127.0.0.1:5106');
 *   const { data } = await api.POST('/auth/demo-login', { body: { handle: 'client1' } });
 *   api.signIn(data!.token);
 *   await api.POST('/reservations', { body: { slotId, idempotencyKey: crypto.randomUUID() } });
 */
import createClient, { type ClientOptions } from 'openapi-fetch';
import type { components, paths } from './schema';

export type { components, paths };
export type Schemas = components['schemas'];
export type Reservation = Schemas['Reservation'];
export type Slot = Schemas['Slot'];
export type User = Schemas['User'];
export type Availability = Schemas['Availability'];
export type TeamMember = Schemas['TeamMember'];
export type SharedCalendar = Schemas['SharedCalendar'];
export type ApiError = Schemas['Error'];
export {
  SERVICE_UNREACHABLE,
  signInError,
  type SignInMode,
} from './signInMessages';

export function createReservationClient(
  baseUrl: string,
  options: Omit<ClientOptions, 'baseUrl'> = {}
) {
  let token: string | undefined;
  const client = createClient<paths>({ baseUrl, ...options });
  client.use({
    onRequest({ request }) {
      if (token) request.headers.set('Authorization', `Bearer ${token}`);
      return request;
    },
  });
  return Object.assign(client, {
    signIn(sessionToken: string) {
      token = sessionToken;
    },
    /** Forgets the token on this device only (see logout). */
    signOut() {
      token = undefined;
    },
    /**
     * Ends the session on the server (or every session, with everywhere),
     * then forgets the token here. Offline or already ended, it still
     * signs out locally; the result says whether the server confirmed.
     */
    async logout({ everywhere = false } = {}): Promise<boolean> {
      let confirmed = false;
      // Taken now: the caller usually clears its own state right after.
      const current = token;
      token = undefined;
      if (current) {
        try {
          const { response } = await client.POST(
            everywhere ? '/auth/logout-all' : '/auth/logout',
            { headers: { Authorization: `Bearer ${current}` } }
          );
          confirmed = response.status === 204;
        } catch {
          confirmed = false;
        }
      }
      return confirmed;
    },
  });
}

export type ReservationClient = ReturnType<typeof createReservationClient>;
