import { useEffect, type ReactElement } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Chip,
  Dialog,
  EmptyState,
  ErrorState,
  FormaProvider,
  IconButton,
  Input,
  LoadingState,
  OfflineBanner,
  Progress,
  Select,
  Skeleton,
  Tabs,
  ToastProvider,
  useToast,
} from '../../src/web';

/** One representative fixture per component, reused by the axe sweep. */
export const fixtures: Record<string, () => ReactElement> = {
  Button: () => (
    <>
      <Button>Save</Button>
      <Button variant="secondary" size="sm">
        Cancel
      </Button>
      <Button variant="ghost" size="lg" iconStart="+">
        Add
      </Button>
      <Button variant="danger" loading>
        Delete
      </Button>
      <Button disabled>Disabled</Button>
    </>
  ),
  IconButton: () => <IconButton label="Close" icon="×" />,
  Input: () => (
    <>
      <Input label="Email" type="email" hint="We never share it." />
      <Input label="Name" error="Name is required." defaultValue="" />
    </>
  ),
  Select: () => (
    <Select
      label="Time zone"
      defaultValue="pst"
      hint="Times are shown in this zone."
      options={[
        { value: 'pst', label: 'Pacific' },
        { value: 'est', label: 'Eastern' },
        { value: 'utc', label: 'UTC', disabled: true },
      ]}
    />
  ),
  Checkbox: () => (
    <>
      <Checkbox label="Remember me" />
      <Checkbox label="Select all" indeterminate />
    </>
  ),
  Tabs: () => (
    <Tabs
      label="Schedule views"
      items={[
        { id: 'day', label: 'Day' },
        { id: 'week', label: 'Week' },
        { id: 'month', label: 'Month', disabled: true },
      ]}
    >
      {(id) => <p>{id} view</p>}
    </Tabs>
  ),
  Chip: () => (
    <>
      <Chip label="Morning" selected onPress={() => {}} />
      <Chip label="Static" />
      <Chip label="Dr. Lee" onRemove={() => {}} />
    </>
  ),
  Card: () => (
    <Card as="article" interactive>
      <h2>Thursday</h2>
      <p>3 slots free</p>
    </Card>
  ),
  Dialog: () => (
    <Dialog
      open
      onOpenChange={() => {}}
      title="Confirm booking"
      description="Hold expires in 15 minutes."
    >
      <Button>Confirm</Button>
    </Dialog>
  ),
  Sheet: () => (
    <Dialog open onOpenChange={() => {}} title="Filters" variant="sheet">
      <Checkbox label="Only free slots" />
    </Dialog>
  ),
  Toast: () => {
    function Trigger() {
      const toast = useToast();
      useEffect(() => {
        toast.show({ title: 'Saved', tone: 'success' });
        toast.show({
          title: 'Failed',
          tone: 'danger',
          action: { label: 'Retry', onPress: () => {} },
        });
      }, [toast]);
      return null;
    }
    return (
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
  },
  Progress: () => (
    <>
      <Progress label="Upload" value={40} />
      <Progress label="Loading slots" />
    </>
  ),
  Skeleton: () => (
    <div aria-busy="true">
      <Skeleton width={120} />
    </div>
  ),
  EmptyState: () => (
    <EmptyState
      title="No bookings yet"
      description="Pick a day to see free slots."
      action={<Button>Pick a day</Button>}
    />
  ),
  ErrorState: () => <ErrorState title="Could not load" onRetry={() => {}} />,
  LoadingState: () => <LoadingState label="Loading schedule" />,
  OfflineBanner: () => <OfflineBanner online={false} />,
};

export const withProvider = (
  element: ReactElement,
  brand: 'reservation' | 'pokedex' | 'bookverse' = 'reservation',
  mode: 'light' | 'dark' = 'light'
) => (
  <FormaProvider brand={brand} mode={mode}>
    <main>{element}</main>
  </FormaProvider>
);
