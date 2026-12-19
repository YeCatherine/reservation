import PageLayout from '../components/ui/PageLayout.tsx';
import Assistant from '../assistant/Assistant.tsx';

/** The booking assistant, on the Reservation API like /book. */
export default function AssistantPage() {
  return (
    <PageLayout title="Booking assistant">
      <Assistant />
    </PageLayout>
  );
}
