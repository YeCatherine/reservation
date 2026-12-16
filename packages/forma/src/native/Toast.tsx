import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, View } from 'react-native';
import type { ToastOptions, Tone } from '../contracts';
import { Button, IconButton } from './Button';
import { useFormaTheme } from './context';
import { FormaText } from './Text';
import { DEFAULT_TOAST_DURATION, ToastContext } from './toastContext';

interface ToastRecord extends ToastOptions {
  id: number;
  tone: Tone;
}

/** Danger and warning interrupt; info and success wait their turn. */
const isUrgent = (tone: Tone) => tone === 'danger' || tone === 'warning';

const spoken = (t: ToastOptions) =>
  t.description ? `${t.title}. ${t.description}` : t.title;

function ToastItem({
  toast,
  screenReader,
  onDismiss,
}: {
  toast: ToastRecord;
  screenReader: boolean;
  onDismiss: (id: number) => void;
}): ReactElement {
  const { theme } = useFormaTheme();
  const t = theme.component.toast;
  const { id, duration = DEFAULT_TOAST_DURATION } = toast;
  // There is no hover on touch screens: with a screen reader running, a
  // toast that offers an action stays until dismissed (WCAG 2.2.1).
  const stays = screenReader && !!toast.action;
  useEffect(() => {
    if (stays || !Number.isFinite(duration)) return;
    const timer = setTimeout(() => onDismiss(id), duration);
    return () => clearTimeout(timer);
  }, [id, duration, stays, onDismiss]);
  const urgent = isUrgent(toast.tone);
  return (
    <View
      testID={`forma-toast-${toast.tone}`}
      accessibilityRole={urgent ? 'alert' : 'summary'}
      accessibilityLiveRegion={urgent ? 'assertive' : 'polite'}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: theme.space['3'],
        padding: t.padding,
        borderRadius: t.radius,
        borderWidth: 1,
        borderColor: t.border,
        borderLeftWidth: 4,
        borderLeftColor: theme.color[toast.tone],
        backgroundColor: t.bg,
      }}
    >
      <View style={{ flex: 1, gap: theme.space['1'] }}>
        <FormaText weight="semibold" color={t.fg}>
          {toast.title}
        </FormaText>
        {toast.description ? (
          <FormaText variant="label" color={theme.color.textMuted}>
            {toast.description}
          </FormaText>
        ) : null}
        {toast.action && (
          <View style={{ alignSelf: 'flex-start' }}>
            <Button
              variant="ghost"
              size="sm"
              onPress={() => {
                toast.action?.onPress();
                onDismiss(id);
              }}
            >
              {toast.action.label}
            </Button>
          </View>
        )}
      </View>
      <IconButton
        label={`Dismiss: ${toast.title}`}
        size="sm"
        icon={<FormaText color={t.fg}>×</FormaText>}
        onPress={() => onDismiss(id)}
      />
    </View>
  );
}

/**
 * Holds toasts, shows them above the bottom edge and announces each one:
 * announceForAccessibility for VoiceOver, live regions for TalkBack.
 */
export function ToastProvider({
  children,
}: {
  children?: ReactNode;
}): ReactElement {
  const { theme } = useFormaTheme();
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const [screenReader, setScreenReader] = useState(false);
  const nextId = useRef(0);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isScreenReaderEnabled().then((on) => {
      if (active && on) setScreenReader(true);
    });
    const sub = AccessibilityInfo.addEventListener(
      'screenReaderChanged',
      setScreenReader
    );
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);
  const show = useCallback((options: ToastOptions) => {
    const id = ++nextId.current;
    setToasts((current) => [
      ...current,
      { ...options, id, tone: options.tone ?? 'info' },
    ]);
    AccessibilityInfo.announceForAccessibility(spoken(options));
    return id;
  }, []);
  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: theme.space['4'],
          right: theme.space['4'],
          bottom: theme.space['6'],
          gap: theme.space['2'],
        }}
      >
        {toasts.map((toast) => (
          <ToastItem
            key={toast.id}
            toast={toast}
            screenReader={screenReader}
            onDismiss={dismiss}
          />
        ))}
      </View>
    </ToastContext.Provider>
  );
}
