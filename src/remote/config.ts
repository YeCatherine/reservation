/** Build-time settings of the booking remote (see loadBooking.ts). */
export const BOOKING_REMOTE_URL = (
  import.meta.env.VITE_BOOKING_REMOTE_URL || ''
).replace(/\/+$/, '');
export const REMOTE_TIMEOUT_MS =
  Number(import.meta.env.VITE_BOOKING_REMOTE_TIMEOUT_MS) || 4000;
/** "local" keeps the built-in booking on this device (rollback). */
export const SOURCE_KEY = 'reservation.booking.source';
