import type { Availability, Reservation } from './api';

/**
 * The last agenda the app loaded, kept on the device so it still opens
 * with no connection. One entry per account; removed on sign-out.
 */
export type SavedAgenda = {
  savedAt: string;
  bookings: Reservation[];
  windows: Availability[];
};

export const savedAgendaKey = (userId: string) =>
  `reservation.agenda.v1.${userId}`;

/** Reads a stored entry; anything unreadable counts as nothing saved. */
export function parseSavedAgenda(raw: string | null): SavedAgenda | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<SavedAgenda>;
    if (
      typeof value.savedAt !== 'string' ||
      Number.isNaN(Date.parse(value.savedAt)) ||
      !Array.isArray(value.bookings)
    )
      return null;
    return {
      savedAt: value.savedAt,
      bookings: value.bookings,
      windows: Array.isArray(value.windows) ? value.windows : [],
    };
  } catch {
    return null;
  }
}
