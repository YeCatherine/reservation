import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type ReactElement,
} from 'react';
import type { ToastOptions, Tone } from '../contracts';
import { DEFAULT_TOAST_DURATION, ToastContext } from './toastContext';

interface ToastRecord extends ToastOptions {
  id: number;
  tone: Tone;
}

/** Danger and warning interrupt (role=alert); info and success wait (status). */
const isUrgent = (tone: Tone) => tone === 'danger' || tone === 'warning';

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastRecord;
  onDismiss: (id: number) => void;
}): ReactElement {
  const { id, duration = DEFAULT_TOAST_DURATION } = toast;
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || !Number.isFinite(duration)) return;
    const timer = setTimeout(() => onDismiss(id), duration);
    return () => clearTimeout(timer);
  }, [id, duration, paused, onDismiss]);

  return (
    <li
      className="forma-toast"
      data-tone={toast.tone}
      // Hovering or focusing a toast pauses auto-dismiss (WCAG 2.2.1).
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="forma-toast-body">
        <p className="forma-toast-title">{toast.title}</p>
        {toast.description && (
          <p className="forma-toast-description">{toast.description}</p>
        )}
      </div>
      {toast.action && (
        <button
          type="button"
          className="forma-toast-action forma-focusable"
          onClick={() => {
            toast.action?.onPress();
            onDismiss(id);
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        className="forma-toast-close forma-focusable"
        aria-label={`Dismiss: ${toast.title}`}
        onClick={() => onDismiss(id)}
      >
        <span aria-hidden="true">×</span>
      </button>
    </li>
  );
}

/**
 * Holds toasts and renders two live regions that exist before any toast
 * appears, so screen readers announce additions reliably.
 */
export function ToastProvider({
  children,
}: {
  children?: ReactNode;
}): ReactElement {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback((options: ToastOptions) => {
    const id = ++nextId.current;
    setToasts((current) => [
      ...current,
      { ...options, id, tone: options.tone ?? 'info' },
    ]);
    return id;
  }, []);

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);
  const polite = toasts.filter((toast) => !isUrgent(toast.tone));
  const urgent = toasts.filter((toast) => isUrgent(toast.tone));

  return (
    <ToastContext.Provider value={api}>
      {children}
      <section className="forma-toast-region" aria-label="Notifications">
        <div role="status" aria-live="polite">
          <ol className="forma-toast-list">
            {polite.map((toast) => (
              <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
            ))}
          </ol>
        </div>
        <div role="alert" aria-live="assertive">
          <ol className="forma-toast-list">
            {urgent.map((toast) => (
              <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
            ))}
          </ol>
        </div>
      </section>
    </ToastContext.Provider>
  );
}
