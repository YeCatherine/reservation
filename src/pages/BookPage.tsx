import { lazy, Suspense } from 'react';
import PageLayout from '../components/ui/PageLayout.tsx';
import BookVisit from '../booking/BookVisit.tsx';
import { BOOKING_REMOTE_URL } from '../remote/config.ts';

// Loaded only when a remote is configured: builds without one do not ship
// the Module Federation runtime.
const RemoteBooking = lazy(() => import('../remote/RemoteBooking.tsx'));

/**
 * Client booking against the Reservation API (not the mock API). With
 * VITE_BOOKING_REMOTE_URL set the screen comes from the booking remote,
 * with the built-in one as its fallback; otherwise the built-in one.
 */
export default function BookPage() {
  return (
    <PageLayout title="Book a visit">
      {BOOKING_REMOTE_URL ? (
        <Suspense fallback={null}>
          <RemoteBooking url={BOOKING_REMOTE_URL} />
        </Suspense>
      ) : (
        <BookVisit />
      )}
    </PageLayout>
  );
}
