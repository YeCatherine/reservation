import { Dayjs } from 'dayjs';

export type TReservationStatus =
  | 'available'
  | 'reserved'
  | 'booked'
  | 'disabled'
  | 'expired'
  /** A time the client has picked on screen but not reserved yet. */
  | 'selected';

export interface Slot {
  id?: string;
  start: Dayjs | string;
  end: Dayjs | string;
  /** Set on bookable slots; a provider's hours inside a day have none. */
  date?: Dayjs | string;
  status?: TReservationStatus;
  timezone?: string;
  /**
   * List of available providers for the slot with status 'available'.
   */
  availableProviders?: string[];
  /** Exact start (ISO, UTC); bookings are matched on this, not on labels. */
  startsAt?: string;
  /** Viewer's UTC offset at the start, e.g. "UTC-07:00" (tells repeated hours apart). */
  offset?: string;
  tooltipText?: string;
}

export interface Reservation {
  id: string;
  clientId: string;
  providerId: string | number;
  date: string;
  /** The booked slot. */
  slot?: Slot;
  /** Older records list several slots instead. */
  slots?: Slot[];
  timer?: number | null;
  status: TReservationStatus;
  expirationTime?: Dayjs | string;
}

/**
 * One day of published hours, as the legacy provider and client pages use
 * it: the day and the opening-hour ranges on it ("HH:mm" in `timezone`).
 */
export interface AvailableDay {
  id?: string;
  date: string;
  slot: Slot[];
  /** Bookable slots generated for the day, when present. */
  slots?: Slot[];
  /** Filled in for the selected day (see getProvidersAvailabilityForExactDay). */
  start?: Dayjs | string;
  end?: Dayjs | string;
  timezone?: string;
}

export interface Provider {
  id: string;
  name: string;
  schedules: AvailableDay[];
  /**
   * As stored: one opening-hours window per entry. The legacy client page
   * replaces it with merged days after fetching (getProviderAvailability).
   */
  availability: Array<Slot | AvailableDay>;
}

export interface User {
  id: string;
  name: string;
  role: string;
}
