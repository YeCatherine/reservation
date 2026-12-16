import PageLayout from '../components/ui/PageLayout.tsx';
import BookVisit from '../booking/BookVisit.tsx';

/** Client booking against the Reservation API (not the mock API). */
export default function BookPage() {
  return (
    <PageLayout title="Book a visit">
      <BookVisit />
    </PageLayout>
  );
}
