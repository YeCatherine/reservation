import type { ReactElement, ReactNode } from 'react';
import { View } from 'react-native';
import { useFormaTheme } from './context';
import { useAnnounce } from './hooks';
import { FormaText } from './Text';

export interface FieldProps {
  label: string;
  labelId: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

/**
 * Visible label above a control, and hint or error text below. The control
 * itself carries the accessible label and hint; the error is also a live
 * region so it is announced when it appears.
 */
export function Field({
  label,
  labelId,
  hint,
  error,
  children,
}: FieldProps): ReactElement {
  const { theme } = useFormaTheme();
  const t = theme.component.input;
  useAnnounce(error);
  return (
    <View style={{ gap: theme.space['1'] }}>
      <FormaText
        nativeID={labelId}
        variant="label"
        weight="medium"
        importantForAccessibility="no"
        accessibilityElementsHidden
      >
        {label}
      </FormaText>
      {children}
      {error ? (
        <FormaText
          variant="label"
          color={t.errorColor}
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          {error}
        </FormaText>
      ) : hint ? (
        <FormaText
          variant="label"
          color={t.hintColor}
          importantForAccessibility="no"
          accessibilityElementsHidden
        >
          {hint}
        </FormaText>
      ) : null}
    </View>
  );
}
