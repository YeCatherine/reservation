import type { ReactElement } from 'react';
import { View, type ViewProps } from 'react-native';
import type {
  EmptyStateProps,
  ErrorStateProps,
  LoadingStateProps,
  OfflineBannerProps,
} from '../contracts';
import { Button } from './Button';
import { useFormaTheme } from './context';
import { useAnnounce } from './hooks';
import { Progress, Skeleton } from './Progress';
import { FormaText } from './Text';

function StateBox({ children, ...rest }: ViewProps) {
  const { theme } = useFormaTheme();
  return (
    <View
      {...rest}
      style={{
        gap: theme.space['3'],
        padding: theme.space['6'],
        alignItems: 'center',
      }}
    >
      {children}
    </View>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: EmptyStateProps): ReactElement {
  const { theme } = useFormaTheme();
  return (
    <StateBox>
      <FormaText
        variant="heading"
        accessibilityRole="header"
        style={{ textAlign: 'center' }}
      >
        {title}
      </FormaText>
      {description ? (
        <FormaText
          color={theme.color.textMuted}
          style={{ textAlign: 'center' }}
        >
          {description}
        </FormaText>
      ) : null}
      {action}
    </StateBox>
  );
}

/** Announced when it appears; optional retry button. */
export function ErrorState({
  title,
  description,
  onRetry,
  retryLabel = 'Try again',
}: ErrorStateProps): ReactElement {
  const { theme } = useFormaTheme();
  useAnnounce(description ? `${title}. ${description}` : title);
  return (
    <StateBox accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <FormaText
        variant="heading"
        accessibilityRole="header"
        style={{ textAlign: 'center' }}
      >
        {title}
      </FormaText>
      {description ? (
        <FormaText
          color={theme.color.textMuted}
          style={{ textAlign: 'center' }}
        >
          {description}
        </FormaText>
      ) : null}
      {onRetry && (
        <Button variant="secondary" onPress={onRetry}>
          {retryLabel}
        </Button>
      )}
    </StateBox>
  );
}

/** Busy container with a labelled progress indicator and placeholders. */
export function LoadingState({
  label = 'Loading',
}: LoadingStateProps): ReactElement {
  return (
    <StateBox accessibilityState={{ busy: true }}>
      <Progress label={label} />
      <Skeleton height={20} width="60%" />
      <Skeleton height={16} />
      <Skeleton height={16} width="80%" />
    </StateBox>
  );
}

/**
 * Offline notice. React Native has no built-in connectivity API, so pass
 * `online` (for example from @react-native-community/netinfo); undefined
 * counts as online. Announced when the app goes offline.
 */
export function OfflineBanner({
  online = true,
  message = 'You are offline. Changes will sync when the connection returns.',
}: OfflineBannerProps): ReactElement {
  const { theme } = useFormaTheme();
  useAnnounce(!online && message);
  return (
    <View accessibilityLiveRegion="polite">
      {!online && (
        <View
          style={{
            padding: theme.space['3'],
            backgroundColor: theme.color.warningSubtle,
            borderRadius: theme.radius.control,
          }}
        >
          <FormaText color={theme.color.warning}>{message}</FormaText>
        </View>
      )}
    </View>
  );
}
