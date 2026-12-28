/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the Reservation API used by every page. */
  readonly VITE_RESERVATION_API_URL?: string;
  /** Origin of the booking remote (packages/booking-remote); unset = built-in booking only. */
  readonly VITE_BOOKING_REMOTE_URL?: string;
  /** How long /book waits for the remote before using the built-in booking (ms). */
  readonly VITE_BOOKING_REMOTE_TIMEOUT_MS?: string;
}
