import { AvailableDay, Provider, Reservation, Slot } from '../types';
import dayjs, { guessTZ } from './dayJs.ts';
import { DATE_FORMAT, ReservationStatus, TOOLTIP_TEXTS } from '../consts';
import { fetchReservations } from './reservationService.tsx';
import {
  offsetLabel,
  slotStarts,
  wallClockAt,
  wallTimeToInstant,
} from './zonedTime.ts';

/**
 * Generate client-specific time slots for a given day.
 * @param providers - Array of availableProviders.
 * @param date - The date for which to generate slots.
 * @returns Array of time slots.
 */
/** Zone a provider's availability is written in (the mock data's default). */
const DEFAULT_PROVIDER_ZONE = 'America/Los_Angeles';
const SLOT_MINUTES = 15;

/**
 * Generate client time slots for a given day.
 *
 * Availability is a date plus "HH:mm" in the provider's zone. Slots step
 * through real time from there (so a DST gap has no slots and a repeated
 * hour has them twice) and are labelled in the viewer's zone. Each slot
 * carries its start instant (`startsAt`, ISO), which is what bookings are
 * matched on; labels are for display only.
 *
 * @param providers - Array of availableProviders.
 * @param date - The provider-local date for which to generate slots.
 * @param reservations - The client's own reservations.
 * @param selectedTimezone - The viewer's IANA zone.
 * @returns Array of time slots.
 */
export async function generateClientTimeSlotsForDay(
  providers: Provider[],
  date: string,
  reservations: Reservation[],
  selectedTimezone: string
): Promise<Slot[]> {
  const todaysBookedSlots = await fetchReservations(date);

  // Find availability for the given date
  const availabilityMap = new Map<string, Slot | AvailableDay>();
  providers.forEach((provider) => {
    const availability = provider.availability.find((av) => av.date === date);
    if (availability) {
      availabilityMap.set(provider.id, availability);
    }
  });

  const result: Slot[] = [];
  const providerIds = Array.from(availabilityMap.keys());
  if (providerIds.length === 0) {
    return result; // No availableProviders available on the given date
  }

  // Stored as one window per entry; older data nests it as a day.
  const commonAvailability = availabilityMap.get(providerIds[0]) as Slot &
    Partial<Pick<AvailableDay, 'slot'>>;
  const window = commonAvailability?.slot?.[0] ?? commonAvailability;
  if (!window?.start || !window?.end) {
    return result; // No common availability found
  }
  const providerZone = String(
    window.timezone ?? commonAvailability.timezone ?? DEFAULT_PROVIDER_ZONE
  );
  const viewerZone = selectedTimezone || guessTZ;

  slotStarts(
    date,
    String(window.start),
    String(window.end),
    providerZone,
    SLOT_MINUTES
  ).forEach((startsAt) => {
    const timeSlot: Slot = {
      start: wallClockAt(startsAt, viewerZone).time,
      end: wallClockAt(startsAt + SLOT_MINUTES * 60_000, viewerZone).time,
      date,
      startsAt: new Date(startsAt).toISOString(),
      offset: offsetLabel(startsAt, viewerZone),
      status: 'available',
      availableProviders: [...providerIds],
    };

    const { isDisabled, isBooked, isReserved, tooltipText } = getSlotStatus(
      timeSlot,
      todaysBookedSlots,
      dayjs(date),
      reservations,
      providerZone
    );

    if (isDisabled) {
      timeSlot.status = ReservationStatus.DISABLED;
    }
    if (isBooked) {
      timeSlot.status = ReservationStatus.BOOKED;
    }
    if (isReserved) {
      timeSlot.status = ReservationStatus.RESERVED;
    }
    timeSlot.tooltipText = tooltipText;
    result.push(timeSlot);
  });
  return result;
}

/**
 * The start instant of a booked or reserved slot: its `startsAt` when it
 * has one, else its "HH:mm" read in the provider's zone (how bookings were
 * stored before slots carried instants).
 */
function bookingStart(
  booking: { date?: string; slot?: Slot | Slot[] },
  fallbackDate: string,
  providerZone: string
): number | null {
  const slot = Array.isArray(booking?.slot) ? booking.slot[0] : booking?.slot;
  if (!slot) return null;
  if (slot.startsAt) return Date.parse(String(slot.startsAt));
  if (typeof slot.start !== 'string') return null;
  return wallTimeToInstant(
    booking.date ?? fallbackDate,
    slot.start,
    providerZone
  );
}

/**
 * Get the status of a slot, matching bookings by start instant.
 * @param {Object} slot - The time slot object (with `startsAt`).
 * @returns {Object} The status and tooltip text for the slot.
 */
export const getSlotStatus = (
  slot: Slot,
  todaysBookedSlots,
  selectedDate,
  reservations,
  providerZone: string = DEFAULT_PROVIDER_ZONE
) => {
  const date = selectedDate.format(DATE_FORMAT);
  const slotStart = slot.startsAt
    ? Date.parse(String(slot.startsAt))
    : wallTimeToInstant(date, String(slot.start), providerZone);
  const sameStart = (booking) =>
    bookingStart(booking, date, providerZone) === slotStart;

  const bookedSlot = todaysBookedSlots?.find(sameStart);

  if (slotStart < Date.now() + 24 * 60 * 60 * 1000) {
    return { isDisabled: true, tooltipText: 'Please book in 24 hours ahead' };
  }

  if (bookedSlot) {
    switch (bookedSlot.status) {
      case ReservationStatus.BOOKED:
        return {
          isBooked: true,
          status: ReservationStatus.BOOKED,
          tooltipText: TOOLTIP_TEXTS.BOOKED,
        };

      case ReservationStatus.RESERVED:
        return {
          isReserved: true,
          status: ReservationStatus.RESERVED,
          tooltipText: TOOLTIP_TEXTS.RESERVED,
        };

      case ReservationStatus.DISABLED:
        return {
          isDisabled: true,
          status: ReservationStatus.DISABLED,
          tooltipText: TOOLTIP_TEXTS.DISABLED,
        };

      case ReservationStatus.AVAILABLE:
        return {
          isAvailable: true,
          status: ReservationStatus.AVAILABLE,
          tooltipText: TOOLTIP_TEXTS.AVAILABLE,
        };
      default:
        return {};
    }
  }

  if (reservations?.find(sameStart)) {
    return { isReserved: true, tooltipText: 'Reserved' };
  }
  return {};
};
