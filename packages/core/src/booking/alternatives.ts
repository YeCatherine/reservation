export { afterClaim, type NextStep } from './claimOutcome';

/** The slot fields the suggestions need. */
export type SlotLike = { id: string; startsAt: string; status: string };

/**
 * Free slots to offer when the wanted one is gone: the ones nearest to it
 * in time, before or after (an earlier one wins a tie), listed in time
 * order.
 */
export function suggestAlternatives<T extends SlotLike>(
  slots: T[],
  wantedStartsAt: string,
  limit = 3
): T[] {
  const wanted = Date.parse(wantedStartsAt);
  return slots
    .filter((s) => s.status === 'free' && s.startsAt !== wantedStartsAt)
    .sort((a, b) => {
      const da = Math.abs(Date.parse(a.startsAt) - wanted);
      const db = Math.abs(Date.parse(b.startsAt) - wanted);
      return da - db || Date.parse(a.startsAt) - Date.parse(b.startsAt);
    })
    .slice(0, limit)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

/** Reservations still worth showing: held or confirmed, not yet over. */
export function upcoming<
  T extends { status: string; endsAt: string; startsAt: string },
>(reservations: T[], now: Date): T[] {
  return reservations
    .filter(
      (r) =>
        (r.status === 'held' || r.status === 'confirmed') &&
        Date.parse(r.endsAt) > now.getTime()
    )
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}
