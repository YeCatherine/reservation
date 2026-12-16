import { Dayjs } from 'dayjs';

export type TReservationStatus =
  | 'available'
  | 'reserved'
  | 'booked'
  | 'disabled'
  | 'expired';

export interface Slot {
  id?: string;
  start: Dayjs | string;
  end: Dayjs | string;
  date: Dayjs | string; // Ensure date property is included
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
  // @todo merge to 1 param
  slot?: Slot[];
  timer?: number | null;
  status: TReservationStatus;
  expirationTime?: Dayjs | string;
}

export interface Provider {
  // id: number | string;
  id: string;
  name: string;
  schedules: Reservation[];
  availability: Reservation[];
}

export interface User {
  id: string;
  name: string;
  role: string;
}
