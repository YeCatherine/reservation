import { useEffect, useState, type ReactElement } from 'react';
import type {
  EmptyStateProps,
  ErrorStateProps,
  LoadingStateProps,
  OfflineBannerProps,
} from '../contracts';
import { Button } from './Button';
import { Progress, Skeleton } from './Progress';

export function EmptyState({
  title,
  description,
  action,
  headingLevel = 2,
}: EmptyStateProps): ReactElement {
  const Heading = `h${headingLevel}` as const;
  return (
    <section className="forma-state" data-kind="empty">
      <Heading className="forma-state-title">{title}</Heading>
      {description && <p className="forma-state-description">{description}</p>}
      {action && <div className="forma-state-action">{action}</div>}
    </section>
  );
}

export function ErrorState({
  title,
  description,
  onRetry,
  retryLabel = 'Try again',
  headingLevel = 2,
}: ErrorStateProps): ReactElement {
  const Heading = `h${headingLevel}` as const;
  return (
    <section className="forma-state" data-kind="error" role="alert">
      <Heading className="forma-state-title">{title}</Heading>
      {description && <p className="forma-state-description">{description}</p>}
      {onRetry && (
        <div className="forma-state-action">
          <Button variant="secondary" onPress={onRetry}>
            {retryLabel}
          </Button>
        </div>
      )}
    </section>
  );
}

export function LoadingState({
  label = 'Loading',
}: LoadingStateProps): ReactElement {
  return (
    <section className="forma-state" data-kind="loading" aria-busy="true">
      <Progress label={label} />
      <Skeleton height={20} width="60%" />
      <Skeleton height={16} />
      <Skeleton height={16} width="80%" />
    </section>
  );
}

function useOnline(): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

/** Announces (role=status) when the browser goes offline; renders nothing online. */
export function OfflineBanner({
  online: override,
  message = 'You are offline. Changes will sync when the connection returns.',
}: OfflineBannerProps): ReactElement {
  const detected = useOnline();
  const online = override ?? detected;
  return (
    <div role="status" className="forma-offline-region">
      {!online && <p className="forma-offline-banner">{message}</p>}
    </div>
  );
}
