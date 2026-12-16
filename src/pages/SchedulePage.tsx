import PageLayout from '../components/ui/PageLayout.tsx';
import ProviderSchedule from '../schedule/ProviderSchedule.tsx';

/** A provider's week on the Reservation API. */
export default function SchedulePage() {
  return (
    <PageLayout title="Your schedule">
      <ProviderSchedule />
    </PageLayout>
  );
}
