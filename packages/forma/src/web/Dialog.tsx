import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
} from 'react';
import { createPortal } from 'react-dom';
import type { DialogProps } from '../contracts';
import { themeAttributes, useForma } from './context';
import { focusableWithin } from './focusable';
import { useFormaId } from './useFormaId';

/**
 * Modal dialog or bottom sheet. Traps Tab inside, closes on Escape or an
 * overlay click, and returns focus to the element that opened it.
 * The portal renders after mount, so server rendering emits nothing.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  variant = 'dialog',
}: DialogProps): ReactElement | null {
  const id = useFormaId();
  const theme = useForma();
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<Element | null>(null);
  const wasOpenRef = useRef(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  // Remember the opener while rendering the opening frame: by the time
  // effects run, autoFocus inside the dialog has already moved focus.
  if (open && !wasOpenRef.current && typeof document !== 'undefined') {
    returnFocusRef.current = document.activeElement;
  }
  wasOpenRef.current = open;

  useEffect(() => {
    if (!open || !mounted) return;
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) {
      (focusableWithin(panel)[0] ?? panel).focus();
    }
    return () => {
      const target = returnFocusRef.current;
      if (target instanceof HTMLElement && document.contains(target)) {
        target.focus();
      }
    };
  }, [open, mounted]);

  if (!open || !mounted) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onOpenChange(false);
      return;
    }
    if (event.key !== 'Tab' || !panelRef.current) return;
    const items = focusableWithin(panelRef.current);
    if (items.length === 0) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    const inside = items.includes(active as HTMLElement);
    // Wrap at the ends, and pull focus back in from anywhere else (the
    // panel itself, or an element the focusable query does not list).
    if (event.shiftKey && (!inside || active === first)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (!inside || active === last)) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div {...themeAttributes(theme)} className="forma-root forma-portal">
      <div
        className="forma-overlay"
        data-variant={variant}
        onMouseDown={(event) => {
          if (event.target !== event.currentTarget) return;
          // Without this the browser moves focus to <body> after the
          // dialog has already returned it to the opener.
          event.preventDefault();
          onOpenChange(false);
        }}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${id}-title`}
          aria-describedby={description ? `${id}-description` : undefined}
          className="forma-dialog"
          data-variant={variant}
          tabIndex={-1}
          onKeyDown={onKeyDown}
        >
          {variant === 'sheet' && (
            <div className="forma-sheet-handle" aria-hidden="true" />
          )}
          <h2 className="forma-dialog-title" id={`${id}-title`}>
            {title}
          </h2>
          {description && (
            <p className="forma-dialog-description" id={`${id}-description`}>
              {description}
            </p>
          )}
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
