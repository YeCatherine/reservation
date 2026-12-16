import { useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import type { TabsProps } from '../contracts';
import { useFormaId } from './useFormaId';

/**
 * WAI-ARIA tabs with a roving tabindex: Tab enters the list on the selected
 * tab, Arrow keys move (wrapping, skipping disabled tabs) and select, Home and
 * End jump to the first and last enabled tab.
 */
export function Tabs({
  label,
  items,
  value,
  defaultValue,
  onValueChange,
  children,
}: TabsProps): ReactElement {
  const baseId = useFormaId();
  const enabled = items.filter((item) => !item.disabled);
  const [internal, setInternal] = useState(defaultValue);
  const requested = value ?? internal;
  // Items may arrive later or the chosen tab may become disabled: fall back
  // to the first enabled tab so the list always has one Tab stop.
  const selected = enabled.some((item) => item.id === requested)
    ? (requested as string)
    : enabled[0]?.id ?? '';
  const refs = useRef(new Map<string, HTMLButtonElement>());

  const select = (id: string) => {
    if (value === undefined) setInternal(id);
    onValueChange?.(id);
    refs.current.get(id)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = enabled.findIndex((item) => item.id === selected);
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = (index + 1) % enabled.length;
    if (event.key === 'ArrowLeft')
      next = (index - 1 + enabled.length) % enabled.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = enabled.length - 1;
    if (next === null) return;
    event.preventDefault();
    select(enabled[next].id);
  };

  const tabId = (id: string) => `${baseId}-tab-${id}`;
  const panelId = (id: string) => `${baseId}-panel-${id}`;

  return (
    <div className="forma-tabs">
      <div role="tablist" aria-label={label} className="forma-tablist">
        {items.map((item) => {
          const isSelected = item.id === selected;
          return (
            <button
              key={item.id}
              ref={(node) => {
                if (node) refs.current.set(item.id, node);
                else refs.current.delete(item.id);
              }}
              type="button"
              role="tab"
              id={tabId(item.id)}
              className="forma-tab forma-focusable"
              aria-selected={isSelected}
              aria-controls={panelId(item.id)}
              tabIndex={isSelected ? 0 : -1}
              disabled={item.disabled}
              onClick={() => select(item.id)}
              onKeyDown={onKeyDown}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={panelId(selected)}
        aria-labelledby={tabId(selected)}
        className="forma-tabpanel forma-focusable"
        tabIndex={0}
      >
        {children(selected)}
      </div>
    </div>
  );
}
