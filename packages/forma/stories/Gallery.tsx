import { useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Chip,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  LoadingState,
  OfflineBanner,
  Progress,
  Select,
  Skeleton,
  Tabs,
  useToast,
} from '../src/web';

const grid = { display: 'grid', gap: 16 } as const;
const row = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 12,
  alignItems: 'center',
} as const;

/** Every primitive once, in the theme of the surrounding FormaProvider. */
export function Gallery({ idPrefix = '' }: { idPrefix?: string }) {
  const [chip, setChip] = useState(true);
  const toast = useToast();
  return (
    <div style={grid}>
      <div style={row}>
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Danger</Button>
        <Button loading>Saving</Button>
        <Button disabled>Disabled</Button>
        <IconButton label={`${idPrefix}Close`} icon="×" variant="secondary" />
      </div>
      <div style={row}>
        <Input label="Email" type="email" hint="We never share it." />
        <Input label="Name" error="Name is required." />
        <Select
          label="Time zone"
          defaultValue="pst"
          options={[
            { value: 'pst', label: 'Pacific' },
            { value: 'est', label: 'Eastern' },
          ]}
        />
      </div>
      <div style={row}>
        <Checkbox label="Remember me" defaultChecked />
        <Checkbox label="Select all" indeterminate />
        <Chip label="Morning" selected={chip} onPress={() => setChip(!chip)} />
        <Chip label="Dr. Lee" onRemove={() => {}} />
        <Button
          variant="secondary"
          onPress={() => toast.show({ title: 'Saved', tone: 'success' })}
        >
          Show toast
        </Button>
      </div>
      <Tabs
        label={`${idPrefix}Schedule views`}
        items={[
          { id: 'day', label: 'Day' },
          { id: 'week', label: 'Week' },
          { id: 'month', label: 'Month', disabled: true },
        ]}
      >
        {(id) => <p>Showing the {id} view.</p>}
      </Tabs>
      <div style={{ ...row, alignItems: 'stretch' }}>
        <Card interactive style={{ minWidth: 220 }}>
          <h3 style={{ marginTop: 0 }}>Thursday</h3>
          <p>3 slots free</p>
          <Progress label={`${idPrefix}Booked`} value={40} />
        </Card>
        <Card style={{ minWidth: 220 }} aria-busy="true">
          <Skeleton height={20} width="60%" />
          <div style={{ height: 8 }} />
          <Skeleton />
        </Card>
      </div>
      <OfflineBanner online={false} />
      <div style={{ ...row, alignItems: 'stretch' }}>
        <Card style={{ flex: 1 }}>
          <EmptyState
            title="No bookings yet"
            description="Pick a day to see free slots."
          />
        </Card>
        <Card style={{ flex: 1 }}>
          <ErrorState
            title="Could not load"
            description="Check your connection."
            onRetry={() => {}}
          />
        </Card>
        <Card style={{ flex: 1 }}>
          <LoadingState label={`${idPrefix}Loading schedule`} />
        </Card>
      </div>
    </div>
  );
}
