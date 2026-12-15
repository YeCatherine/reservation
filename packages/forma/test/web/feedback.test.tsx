import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_TOAST_DURATION,
  Dialog,
  EmptyState,
  ErrorState,
  FormaProvider,
  LoadingState,
  OfflineBanner,
  Progress,
  Skeleton,
  ToastProvider,
  useToast,
  type ToastOptions,
} from '../../src/web';

function Toaster({ toasts }: { toasts: ToastOptions[] }) {
  const toast = useToast();
  useEffect(() => {
    toasts.forEach((options) => toast.show(options));
  }, [toast, toasts]);
  return null;
}

describe('Toast', () => {
  afterEach(() => vi.useRealTimers());

  it('routes info/success to a polite status region and warning/danger to an alert', () => {
    render(
      <ToastProvider>
        <Toaster
          toasts={[
            { title: 'Saved', tone: 'success' },
            { title: 'Heads up' },
            { title: 'Slot taken', tone: 'warning' },
            { title: 'Failed', tone: 'danger' },
          ]}
        />
      </ToastProvider>
    );
    const status = screen.getByRole('status');
    const alert = screen.getByRole('alert');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(alert).toHaveAttribute('aria-live', 'assertive');
    expect(status).toHaveTextContent('Saved');
    expect(status).toHaveTextContent('Heads up');
    expect(alert).toHaveTextContent('Slot taken');
    expect(alert).toHaveTextContent('Failed');
  });

  it('auto-dismisses after the duration, but not while hovered', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Toaster toasts={[{ title: 'One' }, { title: 'Two' }]} />
      </ToastProvider>
    );
    fireEvent.mouseEnter(screen.getByText('Two').closest('li') as Element);
    act(() => vi.advanceTimersByTime(DEFAULT_TOAST_DURATION + 1));
    expect(screen.queryByText('One')).not.toBeInTheDocument();
    expect(screen.getByText('Two')).toBeInTheDocument();
  });

  it('runs the action and dismisses; the close button is named', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(
      <ToastProvider>
        <Toaster
          toasts={[
            {
              title: 'Deleted',
              duration: Infinity,
              action: { label: 'Undo', onPress },
            },
            { title: 'Other', duration: Infinity },
          ]}
        />
      </ToastProvider>
    );
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onPress).toHaveBeenCalledOnce();
    expect(screen.queryByText('Deleted')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dismiss: Other' }));
    expect(screen.queryByText('Other')).not.toBeInTheDocument();
  });

  it('useToast outside the provider fails loudly', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Toaster toasts={[]} />)).toThrow(/ToastProvider/);
    spy.mockRestore();
  });
});

describe('Progress and Skeleton', () => {
  it('determinate progress reports clamped values', () => {
    render(<Progress label="Upload" value={150} max={200} />);
    const bar = screen.getByRole('progressbar', { name: 'Upload' });
    expect(bar).toHaveAttribute('aria-valuenow', '150');
    expect(bar).toHaveAttribute('aria-valuemax', '200');
    render(<Progress label="Over" value={500} />);
    expect(screen.getByRole('progressbar', { name: 'Over' })).toHaveAttribute(
      'aria-valuenow',
      '100'
    );
  });

  it('indeterminate progress omits aria-valuenow', () => {
    render(<Progress label="Loading" />);
    const bar = screen.getByRole('progressbar', { name: 'Loading' });
    expect(bar).not.toHaveAttribute('aria-valuenow');
    expect(bar).toHaveAttribute('data-indeterminate', 'true');
  });

  it('skeletons are hidden from assistive tech; numbers become px', () => {
    const { container } = render(<Skeleton width={120} height="2rem" />);
    const skeleton = container.querySelector('.forma-skeleton') as HTMLElement;
    expect(skeleton).toHaveAttribute('aria-hidden', 'true');
    expect(skeleton.style.width).toBe('120px');
    expect(skeleton.style.height).toBe('2rem');
  });
});

describe('States kit', () => {
  it('EmptyState shows a heading, description and action', () => {
    render(
      <EmptyState
        title="Nothing here"
        description="Try another day."
        action={<a href="/new">New booking</a>}
      />
    );
    expect(
      screen.getByRole('heading', { name: 'Nothing here' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'New booking' })
    ).toBeInTheDocument();
  });

  it('ErrorState is announced and its retry button works', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<ErrorState title="Could not load" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('LoadingState marks itself busy and names its progress', () => {
    const { container } = render(<LoadingState label="Loading slots" />);
    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true');
    expect(
      screen.getByRole('progressbar', { name: 'Loading slots' })
    ).toBeInTheDocument();
  });

  it('OfflineBanner follows browser online/offline events', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    render(<OfflineBanner />);
    const region = screen.getByRole('status');
    expect(region).toBeEmptyDOMElement();
    online.mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(region).toHaveTextContent(/offline/i);
    online.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(region).toBeEmptyDOMElement();
    online.mockRestore();
  });
});

describe('FormaProvider', () => {
  it('scopes brand and mode with data attributes', () => {
    const { container } = render(
      <FormaProvider brand="pokedex" mode="dark">
        <p>hi</p>
      </FormaProvider>
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveAttribute('data-forma-brand', 'pokedex');
    expect(root).toHaveAttribute('data-forma-theme', 'dark');
    expect(root).toHaveClass('forma-root');
  });

  it('omits data-forma-theme so the OS preference applies when mode is unset', () => {
    const { container } = render(<FormaProvider brand="bookverse" />);
    expect(container.firstElementChild).not.toHaveAttribute('data-forma-theme');
  });

  it('dialogs portalled to <body> keep the theme of their provider', () => {
    render(
      <FormaProvider brand="bookverse" mode="light">
        <Dialog open onOpenChange={() => {}} title="Themed" />
      </FormaProvider>
    );
    const scope = screen
      .getByRole('dialog', { name: 'Themed' })
      .closest('[data-forma-brand]');
    expect(scope).toHaveAttribute('data-forma-brand', 'bookverse');
    expect(scope).toHaveAttribute('data-forma-theme', 'light');
    expect(scope?.parentElement).toBe(document.body);
  });
});
