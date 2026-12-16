import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Controlled when `value` is defined, otherwise keeps its own state. */
export function useControllable<T>(
  value: T | undefined,
  defaultValue: T,
  onChange?: (next: T) => void
): [T, (next: T) => void] {
  const [internal, setInternal] = useState(defaultValue);
  const current = value === undefined ? internal : value;
  const set = (next: T) => {
    if (value === undefined) setInternal(next);
    onChange?.(next);
  };
  return [current, set];
}

/** The system "Reduce motion" setting, kept up to date. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      // Starts false; only a change needs a render.
      if (active && value) setReduced(true);
    });
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduced
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

/** Accessible hint for a control: the error wins over the hint. */
export const fieldHint = (hint?: string, error?: string) =>
  error ? `Error: ${error}` : hint;

/**
 * Speaks `message` when it appears or changes (iOS VoiceOver has no live
 * regions; Android also gets accessibilityLiveRegion on the element).
 */
export function useAnnounce(message: string | undefined | false): void {
  useEffect(() => {
    if (message) AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
}
