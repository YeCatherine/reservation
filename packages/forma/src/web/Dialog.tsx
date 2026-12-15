import { useEffect, useRef, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { DialogProps } from '../contracts';
import { themeAttributes, useForma } from './context';
import { focusableWithin } from './focusable';
import { useFormaId } from './useFormaId';

/**
 * Modal dialog or bottom sheet. Traps Tab inside, closes on Escape or an
 * overlay click, and returns focus to the element that opened it.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  variant = 'dialog',
}: DialogProps) {
  const id = useFormaId();
  const theme = useForma();
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    if (panel) (focusableWithin(panel)[0] ?? panel).focus();
    return () => {
      const target = returnFocusRef.current;
      if (target && document.contains(target)) target.focus();
    };
  }, [open]);

  if (!open) return null;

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
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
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
          if (event.target === event.currentTarget) onOpenChange(false);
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
