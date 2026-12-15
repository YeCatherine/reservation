import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  Button,
  Checkbox,
  Chip,
  Dialog,
  IconButton,
  Input,
  Select,
  Tabs,
} from '../../src/web';

describe('Button', () => {
  it('activates with Enter and Space and is reached by Tab', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(<Button onPress={onPress}>Save</Button>);
    await user.tab();
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('is skipped by Tab when disabled', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Button disabled>Off</Button>
        <Button>On</Button>
      </>
    );
    await user.tab();
    expect(screen.getByRole('button', { name: 'On' })).toHaveFocus();
  });

  it('stays focusable but inert and announces busy while loading', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(
      <Button loading onPress={onPress}>
        Pay
      </Button>
    );
    const button = screen.getByRole('button', { name: 'Pay' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await user.tab();
    expect(button).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onPress).not.toHaveBeenCalled();
  });

  it('defaults to type=button so it never submits a form by accident', () => {
    render(<Button>Go</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });

  it('IconButton takes its accessible name from label', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(<IconButton label="Close dialog" icon="×" onPress={onPress} />);
    await user.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(onPress).toHaveBeenCalledOnce();
  });
});

describe('Input and Select', () => {
  it('Input wires label, hint, error and aria-invalid', async () => {
    const user = userEvent.setup();
    const onChangeText = vi.fn();
    render(
      <Input
        label="Email"
        hint="Work address"
        error="Required"
        onChangeText={onChangeText}
      />
    );
    const input = screen.getByRole('textbox', { name: 'Email' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Required Work address');
    await user.type(input, 'a@b.co');
    expect(onChangeText).toHaveBeenLastCalledWith('a@b.co');
  });

  it('Input without hint or error has no description and is not invalid', () => {
    render(<Input label="Name" />);
    const input = screen.getByRole('textbox', { name: 'Name' });
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
  });

  it('Select is a labelled native combobox that changes by keyboard', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Select
        label="Zone"
        defaultValue="a"
        onValueChange={onValueChange}
        options={[
          { value: 'a', label: 'Alpha' },
          { value: 'b', label: 'Beta' },
        ]}
      />
    );
    const select = screen.getByRole('combobox', { name: 'Zone' });
    await user.tab();
    expect(select).toHaveFocus();
    await user.selectOptions(select, 'b');
    expect(onValueChange).toHaveBeenCalledWith('b');
  });
});

describe('Checkbox', () => {
  it('toggles with Space and reports checked state', async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(<Checkbox label="Agree" onCheckedChange={onCheckedChange} />);
    const box = screen.getByRole('checkbox', { name: 'Agree' });
    await user.tab();
    await user.keyboard(' ');
    expect(box).toBeChecked();
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it('exposes indeterminate as mixed', () => {
    render(<Checkbox label="All" indeterminate />);
    const box = screen.getByRole('checkbox', { name: 'All' });
    expect(box).toHaveAttribute('aria-checked', 'mixed');
    expect((box as HTMLInputElement).indeterminate).toBe(true);
  });
});

describe('Tabs', () => {
  const items = [
    { id: 'day', label: 'Day' },
    { id: 'week', label: 'Week' },
    { id: 'month', label: 'Month', disabled: true },
    { id: 'year', label: 'Year' },
  ];
  const renderTabs = (onValueChange = vi.fn()) =>
    render(
      <>
        <Tabs label="Views" items={items} onValueChange={onValueChange}>
          {(id) => <button type="button">{id} action</button>}
        </Tabs>
        <button type="button">after</button>
      </>
    );
  const tab = (name: string) => screen.getByRole('tab', { name });

  it('uses a roving tabindex: one Tab stop on the selected tab', async () => {
    const user = userEvent.setup();
    renderTabs();
    expect(tab('Day')).toHaveAttribute('tabindex', '0');
    expect(tab('Week')).toHaveAttribute('tabindex', '-1');
    await user.tab();
    expect(tab('Day')).toHaveFocus();
    await user.tab();
    // Next stop is the panel, not the next tab.
    expect(screen.getByRole('tabpanel')).toHaveFocus();
  });

  it('arrows move selection, wrap, and skip disabled tabs', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderTabs(onValueChange);
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(tab('Week')).toHaveFocus();
    expect(tab('Week')).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}');
    expect(tab('Year')).toHaveFocus(); // Month is disabled
    await user.keyboard('{ArrowRight}');
    expect(tab('Day')).toHaveFocus(); // wraps
    await user.keyboard('{ArrowLeft}');
    expect(tab('Year')).toHaveFocus(); // wraps backwards
    expect(onValueChange.mock.calls.map(([id]) => id)).toEqual([
      'week',
      'year',
      'day',
      'year',
    ]);
  });

  it('Home and End jump to the first and last enabled tab', async () => {
    const user = userEvent.setup();
    renderTabs();
    await user.tab();
    await user.keyboard('{End}');
    expect(tab('Year')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(tab('Day')).toHaveFocus();
  });

  it('links each tab to the panel it controls', async () => {
    const user = userEvent.setup();
    renderTabs();
    await user.click(tab('Week'));
    const panel = screen.getByRole('tabpanel', { name: 'Week' });
    expect(tab('Week')).toHaveAttribute('aria-controls', panel.id);
    expect(within(panel).getByText('week action')).toBeInTheDocument();
  });
});

describe('Chip', () => {
  it('toggle chips expose aria-pressed; remove has its own name', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    function Harness() {
      const [on, setOn] = useState(false);
      return (
        <Chip
          label="Morning"
          selected={on}
          onPress={() => setOn(!on)}
          onRemove={onRemove}
        />
      );
    }
    render(<Harness />);
    const chip = screen.getByRole('button', { name: 'Morning' });
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    await user.tab();
    await user.keyboard('{Enter}');
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    await user.tab();
    expect(
      screen.getByRole('button', { name: 'Remove Morning' })
    ).toHaveFocus();
    await user.keyboard(' ');
    expect(onRemove).toHaveBeenCalledOnce();
  });
});

describe('Dialog', () => {
  function Harness({ variant }: { variant?: 'dialog' | 'sheet' }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button">before</button>
        <Button onPress={() => setOpen(true)}>Open</Button>
        <Dialog
          open={open}
          onOpenChange={setOpen}
          title="Confirm"
          description="Are you sure?"
          variant={variant}
        >
          <Button>First</Button>
          <Button onPress={() => setOpen(false)}>Last</Button>
        </Dialog>
      </>
    );
  }

  const open = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Open' }));
    return screen.getByRole('dialog', { name: 'Confirm' });
  };

  it('is a labelled, described modal that focuses its first control', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const dialog = await open(user);
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Are you sure?');
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
  });

  it('traps Tab and Shift+Tab inside', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await open(user);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus();
  });

  it('closes on Escape and restores focus to the opener', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await open(user);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
  });

  it('restores focus after closing from inside, and on overlay click', async () => {
    const user = userEvent.setup();
    render(<Harness variant="sheet" />);
    await open(user);
    await user.click(screen.getByRole('button', { name: 'Last' }));
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
    const dialog = await open(user);
    await user.click(dialog.parentElement as HTMLElement);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('focuses the panel itself when it has no focusable children', async () => {
    render(
      <Dialog open onOpenChange={() => {}} title="Info">
        <p>Nothing to press</p>
      </Dialog>
    );
    await act(async () => {});
    expect(screen.getByRole('dialog', { name: 'Info' })).toHaveFocus();
  });
});
