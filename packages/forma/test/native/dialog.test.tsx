import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Modal, Text } from 'react-native';
import { Button, Dialog, Select } from '../../src/native';
import { fontScalingViolations, renderIn } from './helpers';

afterEach(() => {
  jest.restoreAllMocks();
});

const modal = () => screen.UNSAFE_getByType(Modal);

describe('native Dialog', () => {
  it('renders title as header and description when open', () => {
    renderIn(
      <Dialog
        open
        onOpenChange={() => {}}
        title="Cancel booking?"
        description="The slot is released."
      >
        <Button>Keep</Button>
      </Dialog>
    );
    expect(
      screen.getByRole('header', { name: 'Cancel booking?' })
    ).toBeTruthy();
    expect(screen.getByText('The slot is released.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Keep' })).toBeTruthy();
  });

  it('closed: nothing is rendered', () => {
    renderIn(<Dialog open={false} onOpenChange={() => {}} title="Hidden" />);
    expect(screen.queryByText('Hidden')).toBeNull();
  });

  it('system back (onRequestClose) and overlay tap close it', () => {
    const onOpenChange = jest.fn();
    renderIn(<Dialog open onOpenChange={onOpenChange} title="T" />);
    act(() => modal().props.onRequestClose());
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    onOpenChange.mockClear();
    // The overlay is hidden from assistive tech (the panel is modal).
    fireEvent.press(
      screen.getByTestId('forma-dialog-overlay', {
        includeHiddenElements: true,
      })
    );
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it('moves screen reader focus to the title when shown', () => {
    const focus = jest
      .spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      .mockImplementation(() => {});
    renderIn(<Dialog open onOpenChange={() => {}} title="Focus me" />);
    act(() => modal().props.onShow());
    expect(focus).toHaveBeenCalledTimes(1);
    const [target, event] = focus.mock.calls[0];
    expect(event).toBe('focus');
    // The title's host Text instance is the focus target.
    expect(target).toBeTruthy();
  });

  it('content is modal for assistive tech', () => {
    renderIn(
      <Dialog open onOpenChange={() => {}} title="T">
        <Text>Body</Text>
      </Dialog>
    );
    const views = screen.UNSAFE_root.findAll(
      (n) => n.props.accessibilityViewIsModal === true
    );
    expect(views.length).toBeGreaterThan(0);
  });

  it('animation: fade for dialog, slide for sheet, none under Reduce Motion', async () => {
    renderIn(<Dialog open onOpenChange={() => {}} title="T" />);
    expect(modal().props.animationType).toBe('fade');
    screen.unmount();
    renderIn(<Dialog open onOpenChange={() => {}} title="T" variant="sheet" />);
    expect(modal().props.animationType).toBe('slide');
    screen.unmount();
    // The preset's AccessibilityInfo is already a jest.fn: spyOn returns it, so
    // restoreAllMocks would not undo a permanent mockResolvedValue.
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValueOnce(true);
    renderIn(<Dialog open onOpenChange={() => {}} title="T" variant="sheet" />);
    await act(async () => {});
    expect(modal().props.animationType).toBe('none');
  });

  it('font scaling rules hold for title and description', () => {
    const { root } = renderIn(
      <Dialog
        open
        onOpenChange={() => {}}
        title="T"
        description="D"
        variant="sheet"
      />
    );
    expect(fontScalingViolations(root)).toEqual([]);
  });
});

describe('closing without sight (VoiceOver escape, visible Close)', () => {
  const panel = () =>
    screen.UNSAFE_root.find(
      (n) => typeof n.type === 'string' && n.props.accessibilityViewIsModal
    );

  it.each(['dialog', 'sheet'] as const)(
    '%s: the VoiceOver escape gesture closes it',
    (variant) => {
      const onOpenChange = jest.fn();
      renderIn(
        <Dialog open onOpenChange={onOpenChange} title="T" variant={variant} />
      );
      act(() => panel().props.onAccessibilityEscape());
      expect(onOpenChange).toHaveBeenLastCalledWith(false);
    }
  );

  it('a sheet has a visible, labelled Close button', () => {
    const onOpenChange = jest.fn();
    renderIn(
      <Dialog open onOpenChange={onOpenChange} title="T" variant="sheet" />
    );
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it('Select: the open sheet can be closed without choosing', () => {
    const onValueChange = jest.fn();
    renderIn(
      <Select
        label="Zone"
        options={[
          { value: 'a', label: 'Pacific' },
          { value: 'b', label: 'Eastern' },
        ]}
        onValueChange={onValueChange}
      />
    );
    fireEvent.press(screen.getByRole('button', { name: 'Zone' }));
    expect(screen.getByRole('radio', { name: 'Pacific' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('radio', { name: 'Pacific' })).toBeNull();
    // Escape works too.
    fireEvent.press(screen.getByRole('button', { name: 'Zone' }));
    act(() => panel().props.onAccessibilityEscape());
    expect(screen.queryByRole('radio', { name: 'Pacific' })).toBeNull();
    expect(onValueChange).not.toHaveBeenCalled();
  });
});
