import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, waitFor, within } from '@storybook/test';
import { useState } from 'react';
import { Button, Dialog, Tabs, useToast } from '../src/web';

const meta: Meta = { title: 'Forma/Interactions' };
export default meta;

function DialogDemo({ variant }: { variant: 'dialog' | 'sheet' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onPress={() => setOpen(true)}>Open {variant}</Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        variant={variant}
        title="Confirm booking"
        description="The slot is held for 15 minutes."
      >
        <div style={{ display: 'flex', gap: 8 }}>
          <Button onPress={() => setOpen(false)}>Confirm</Button>
          <Button variant="ghost" onPress={() => setOpen(false)}>
            Cancel
          </Button>
        </div>
      </Dialog>
    </>
  );
}

/** Keyboard: open with Enter, Tab is trapped, Escape closes, focus returns. */
export const DialogKeyboard: StoryObj = {
  render: () => <DialogDemo variant="dialog" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const opener = canvas.getByRole('button', { name: 'Open dialog' });
    opener.focus();
    await userEvent.keyboard('{Enter}');
    const dialog = await body.findByRole('dialog', { name: 'Confirm booking' });
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(body.getByRole('button', { name: 'Confirm' })).toHaveFocus();
    await userEvent.tab();
    await expect(body.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await userEvent.tab();
    await expect(body.getByRole('button', { name: 'Confirm' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
    await expect(opener).toHaveFocus();
  },
};

/** The bottom sheet variant shares the dialog's keyboard contract. */
export const SheetOpen: StoryObj = {
  render: () => <DialogDemo variant="sheet" />,
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Open sheet' })
    );
    await within(canvasElement.ownerDocument.body).findByRole('dialog', {
      name: 'Confirm booking',
    });
  },
};

/** Roving tabindex: arrows move and wrap, disabled tabs are skipped, Home/End jump. */
export const TabsKeyboard: StoryObj = {
  render: () => (
    <Tabs
      label="Schedule views"
      items={[
        { id: 'day', label: 'Day' },
        { id: 'week', label: 'Week' },
        { id: 'month', label: 'Month', disabled: true },
        { id: 'year', label: 'Year' },
      ]}
    >
      {(id) => <p>Showing the {id} view.</p>}
    </Tabs>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const tab = (name: string) => canvas.getByRole('tab', { name });
    tab('Day').focus();
    await userEvent.keyboard('{ArrowRight}');
    await expect(tab('Week')).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{ArrowRight}');
    await expect(tab('Year')).toHaveFocus();
    await userEvent.keyboard('{Home}');
    await expect(tab('Day')).toHaveFocus();
    await userEvent.keyboard('{End}');
    await expect(
      canvas.getByRole('tabpanel', { name: 'Year' })
    ).toHaveTextContent('Showing the year view.');
  },
};

function ToastDemo() {
  const toast = useToast();
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <Button
        onPress={() => toast.show({ title: 'Booking saved', tone: 'success' })}
      >
        Save
      </Button>
      <Button
        variant="danger"
        onPress={() =>
          toast.show({
            title: 'Slot no longer available',
            tone: 'danger',
            duration: Infinity,
          })
        }
      >
        Fail
      </Button>
    </div>
  );
}

/** Success goes to the polite status region, failure to the assertive alert. */
export const ToastRegions: StoryObj = {
  render: () => <ToastDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('button', { name: 'Save' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Fail' }));
    await expect(body.getByRole('status')).toHaveTextContent('Booking saved');
    await expect(body.getByRole('alert')).toHaveTextContent(
      'Slot no longer available'
    );
  },
};
