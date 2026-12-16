/**
 * Regressions from the 5-commit review (9877eca..6c5bd18). Each test failed
 * on the code it was written against.
 */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button, Checkbox, Dialog, Tabs } from '../../src/web';

function DialogHarness({
  autoFocusField = false,
}: {
  autoFocusField?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onPress={() => setOpen(true)}>Open</Button>
      <Dialog open={open} onOpenChange={setOpen} title="Edit">
        <p>Plain text</p>
        {autoFocusField && <input aria-label="Note" autoFocus />}
        <Button>First</Button>
        <Button>Last</Button>
      </Dialog>
      <button type="button">Behind</button>
    </>
  );
}

describe('Dialog focus (review 1, 2, 11)', () => {
  it('keeps Tab and Shift+Tab inside when the panel itself has focus', async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);
    await user.click(screen.getByRole('button', { name: 'Open' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit' });
    act(() => dialog.focus());
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus();
    act(() => dialog.focus());
    await user.tab();
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
  });

  it('returns focus to the opener even when a field inside autoFocuses', async () => {
    const user = userEvent.setup();
    render(<DialogHarness autoFocusField />);
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('textbox', { name: 'Note' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
  });

  it('returns focus to the opener after an overlay click', async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);
    await user.click(screen.getByRole('button', { name: 'Open' }));
    const overlay = screen.getByRole('dialog').parentElement as HTMLElement;
    await user.click(overlay);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
  });
});

describe('Button loading (review 4)', () => {
  it('a loading submit button does not submit its form', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" loading>
          Pay
        </Button>
      </form>
    );
    await user.click(screen.getByRole('button', { name: 'Pay' }));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('Checkbox indeterminate (review 5)', () => {
  it('stays mixed in DOM and ARIA while the prop says indeterminate', async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(
      <Checkbox label="All" indeterminate onCheckedChange={onCheckedChange} />
    );
    const box = screen.getByRole('checkbox', {
      name: 'All',
    }) as HTMLInputElement;
    await user.click(box);
    expect(onCheckedChange).toHaveBeenCalledOnce();
    expect(box.indeterminate).toBe(true);
    expect(box).toHaveAttribute('aria-checked', 'mixed');
  });
});

describe('Tabs selection fallback (review 7)', () => {
  it('items that arrive later still give the list a Tab stop', () => {
    const { rerender } = render(
      <Tabs items={[]}>{(id) => <p>panel {id}</p>}</Tabs>
    );
    rerender(
      <Tabs
        items={[
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
        ]}
      >
        {(id) => <p>panel {id}</p>}
      </Tabs>
    );
    expect(screen.getByRole('tab', { name: 'A' })).toHaveAttribute(
      'tabindex',
      '0'
    );
    expect(screen.getByText('panel a')).toBeInTheDocument();
  });

  it('a disabled selection falls back to the first enabled tab', async () => {
    const user = userEvent.setup();
    render(
      <Tabs
        defaultValue="b"
        items={[
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B', disabled: true },
          { id: 'c', label: 'C' },
        ]}
      >
        {(id) => <p>panel {id}</p>}
      </Tabs>
    );
    expect(screen.getByRole('tab', { name: 'A' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'C' })).toHaveFocus();
  });
});
