import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';
import {
  Card,
  EmptyState,
  ErrorState,
  FormaProvider,
  LoadingState,
  OfflineBanner,
  Progress,
  Skeleton,
  ToastProvider,
  useToast,
  type NativePlatform,
  type ToastApi,
} from '../../src/native';
import { byRole, minTarget, renderIn, touchArea } from './helpers';

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

let api: ToastApi;
function Capture() {
  api = useToast();
  return null;
}
const renderToasts = (platform: NativePlatform = 'ios') =>
  renderIn(
    <ToastProvider>
      <Capture />
    </ToastProvider>,
    { platform }
  );

describe('native Toast', () => {
  it('announces each toast and marks urgency', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    renderToasts();
    act(() => {
      api.show({ title: 'Saved', tone: 'success' });
      api.show({
        title: 'Slot taken',
        description: 'Pick another time',
        tone: 'danger',
      });
    });
    expect(announce).toHaveBeenCalledWith('Saved');
    expect(announce).toHaveBeenCalledWith('Slot taken. Pick another time');
    const polite = screen.getByTestId('forma-toast-success');
    expect(polite.props.accessibilityLiveRegion).toBe('polite');
    const urgent = screen.getByTestId('forma-toast-danger');
    expect(urgent.props.accessibilityRole).toBe('alert');
    expect(urgent.props.accessibilityLiveRegion).toBe('assertive');
  });

  it.each<[NativePlatform, number, string]>([
    // accessibilityLiveRegion is Android-only; iOS ignores it.
    ['ios', 1, 'polite'],
    ['android', 0, 'polite'],
  ])(
    '%s: announced exactly once (announcement %i, live region %s)',
    (platform, announcements, liveRegion) => {
      const announce = jest
        .spyOn(AccessibilityInfo, 'announceForAccessibility')
        .mockImplementation(() => {});
      renderToasts(platform);
      act(() => {
        api.show({ title: 'Saved', tone: 'success' });
      });
      expect(announce).toHaveBeenCalledTimes(announcements);
      expect(
        screen.getByTestId('forma-toast-success').props.accessibilityLiveRegion
      ).toBe(liveRegion);
    }
  );

  it('auto-dismisses after the duration; dismiss button is labelled', () => {
    jest.useFakeTimers();
    renderToasts();
    act(() => {
      api.show({ title: 'Saved' });
      api.show({ title: 'Kept', duration: Infinity });
    });
    act(() => {
      jest.advanceTimersByTime(4999);
    });
    expect(screen.getByText('Saved')).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(screen.queryByText('Saved')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Dismiss: Kept' }));
    expect(screen.queryByText('Kept')).toBeNull();
  });

  it('action runs and dismisses', () => {
    const onPress = jest.fn();
    renderToasts();
    act(() => {
      api.show({ title: 'Cancelled', action: { label: 'Undo', onPress } });
    });
    fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(onPress).toHaveBeenCalled();
    expect(screen.queryByText('Cancelled')).toBeNull();
  });

  it('with a screen reader on, a toast with an action stays until dismissed', async () => {
    jest
      .spyOn(AccessibilityInfo, 'isScreenReaderEnabled')
      .mockResolvedValueOnce(true);
    jest.useFakeTimers();
    renderToasts();
    await act(async () => {});
    act(() => {
      api.show({
        title: 'Cancelled',
        action: { label: 'Undo', onPress: () => {} },
      });
      api.show({ title: 'Plain' });
    });
    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.queryByText('Plain')).toBeNull();
  });

  it('useToast outside the provider throws a clear error', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderIn(<Capture />)).toThrow(
      'useToast must be used inside <ToastProvider>.'
    );
  });
});

describe('native Progress and Skeleton', () => {
  it('determinate: progressbar with label and value', () => {
    renderIn(<Progress label="Upload" value={40} />);
    const bar = screen.getByRole('progressbar', { name: 'Upload' });
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 40 });
    expect(
      screen.getByTestId('forma-progress-fill', { includeHiddenElements: true })
        .props.style.width
    ).toBe('40%');
  });

  it('clamps the value to 0..max', () => {
    renderIn(<Progress label="P" value={150} max={120} />);
    expect(screen.getByRole('progressbar').props.accessibilityValue).toEqual({
      min: 0,
      max: 120,
      now: 120,
    });
  });

  it('indeterminate: busy and no value', () => {
    renderIn(<Progress label="Loading" />);
    const bar = screen.getByRole('progressbar', { name: 'Loading' });
    expect(bar.props.accessibilityValue).toBeUndefined();
    expect(bar.props.accessibilityState).toMatchObject({ busy: true });
  });

  it('skeleton is hidden from screen readers', () => {
    renderIn(<Skeleton />);
    expect(screen.queryByTestId('forma-skeleton')).toBeNull();
    expect(
      screen.getByTestId('forma-skeleton', { includeHiddenElements: true })
    ).toBeTruthy();
  });
});

describe('native states and Card', () => {
  it('EmptyState: header title and action', () => {
    renderIn(
      <EmptyState
        title="No bookings"
        description="Pick a day"
        action={<Text>Act</Text>}
      />
    );
    expect(screen.getByRole('header', { name: 'No bookings' })).toBeTruthy();
    expect(screen.getByText('Act')).toBeTruthy();
  });

  it('ErrorState: alert, announced, retry button', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const onRetry = jest.fn();
    renderIn(
      <ErrorState
        title="Could not load"
        description="Check the connection"
        onRetry={onRetry}
      />
    );
    expect(byRole('alert')).toHaveLength(1);
    expect(announce).toHaveBeenCalledWith(
      'Could not load. Check the connection'
    );
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('LoadingState: busy container with labelled progress', () => {
    renderIn(<LoadingState label="Loading schedule" />);
    expect(
      screen.getByRole('progressbar', { name: 'Loading schedule' })
    ).toBeTruthy();
    const busy = screen.UNSAFE_root.findAll(
      (n) =>
        typeof n.type === 'string' && n.props.accessibilityState?.busy === true
    );
    expect(busy.length).toBeGreaterThanOrEqual(2);
  });

  it('OfflineBanner: nothing online; announced message offline', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { rerender } = renderIn(<OfflineBanner online />);
    expect(screen.queryByText(/offline/)).toBeNull();
    expect(announce).not.toHaveBeenCalled();
    rerender(
      <FormaProvider brand="reservation" platform="ios">
        <OfflineBanner online={false} />
      </FormaProvider>
    );
    expect(screen.getByText(/You are offline/)).toBeTruthy();
    expect(announce).toHaveBeenCalledWith(
      'You are offline. Changes will sync when the connection returns.'
    );
  });

  it('pressable Card is one button meeting the touch target', () => {
    const onPress = jest.fn();
    for (const platform of ['ios', 'android'] as const) {
      renderIn(
        <Card onPress={onPress} accessibilityLabel="Tuesday 10:00">
          <Text>10:00</Text>
        </Card>,
        { platform }
      );
      const card = screen.getByRole('button', { name: 'Tuesday 10:00' });
      expect(touchArea(card).height).toBeGreaterThanOrEqual(
        minTarget[platform]
      );
      fireEvent.press(card);
      screen.unmount();
    }
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('static Card is not a button', () => {
    renderIn(
      <Card>
        <Text>Info</Text>
      </Card>
    );
    expect(screen.queryByRole('button')).toBeNull();
  });
});
