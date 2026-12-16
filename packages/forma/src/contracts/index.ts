/**
 * Platform-neutral component props shared by the web (React DOM) and native
 * (React Native) implementations of Forma. Platform packages may add
 * platform-only props, but never change these.
 */
import type { ReactNode } from 'react';
import type { Brand, Mode } from '../../tokens/semantic';

export type { Brand, Mode };

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type Size = 'sm' | 'md' | 'lg';
export type Tone = 'info' | 'success' | 'warning' | 'danger';

export interface FormaProviderProps {
  brand: Brand;
  /** Omit to follow the operating system (web) or the brand default (native). */
  mode?: Mode;
  children?: ReactNode;
}

export interface ButtonProps {
  variant?: ButtonVariant;
  size?: Size;
  /** Shows a spinner, announces busy and ignores presses. */
  loading?: boolean;
  disabled?: boolean;
  iconStart?: ReactNode;
  iconEnd?: ReactNode;
  onPress?: () => void;
  children: ReactNode;
}

export interface IconButtonProps {
  /** Accessible name; required because the button has no visible text. */
  label: string;
  icon: ReactNode;
  variant?: ButtonVariant;
  size?: Size;
  disabled?: boolean;
  onPress?: () => void;
}

export interface InputProps {
  label: string;
  value?: string;
  defaultValue?: string;
  onChangeText?: (text: string) => void;
  error?: string;
  hint?: string;
  disabled?: boolean;
  type?:
    | 'text'
    | 'email'
    | 'password'
    | 'search'
    | 'tel'
    | 'url'
    | 'number'
    | 'date'
    | 'time'
    | 'datetime-local';
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  label: string;
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  error?: string;
  hint?: string;
  disabled?: boolean;
}

export interface CheckboxProps {
  label: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  indeterminate?: boolean;
}

export interface TabItem {
  id: string;
  label: string;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  /** Accessible name of the tab list (recommended when a page has several). */
  label?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (id: string) => void;
  /** Renders the panel for the selected tab. */
  children: (selectedId: string) => ReactNode;
}

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: ReactNode;
  onRemove?: () => void;
}

export interface CardProps {
  interactive?: boolean;
  children?: ReactNode;
}

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  variant?: 'dialog' | 'sheet';
}

export interface ToastOptions {
  tone?: Tone;
  title: string;
  description?: string;
  action?: { label: string; onPress: () => void };
  /** Milliseconds before auto-dismiss; Infinity keeps it until dismissed. */
  duration?: number;
}

export interface ProgressProps {
  /** Omit for an indeterminate progress indicator. */
  value?: number;
  max?: number;
  label: string;
}

export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
}

/** Heading level of a state's title (web: h1–h6; native: always a header). */
export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface EmptyStateProps {
  title: string;
  /** Default 2. */
  headingLevel?: HeadingLevel;
  description?: string;
  action?: ReactNode;
}

export interface ErrorStateProps {
  title: string;
  /** Default 2. */
  headingLevel?: HeadingLevel;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export interface LoadingStateProps {
  label?: string;
}

export interface OfflineBannerProps {
  /** Overrides detection (navigator.onLine / NetInfo); mainly for tests. */
  online?: boolean;
  message?: string;
}
