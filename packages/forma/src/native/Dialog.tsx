import { useRef, type ReactElement } from 'react';
import {
  AccessibilityInfo,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { DialogProps } from '../contracts';
import { useFormaTheme } from './context';
import { useReducedMotion } from './hooks';
import { FormaText } from './Text';

/**
 * Modal dialog or bottom sheet on React Native's Modal. The system back
 * gesture/button and a tap on the overlay close it. When it opens, screen
 * reader focus moves to the title. Reduce motion turns the animation off.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  variant = 'dialog',
}: DialogProps): ReactElement {
  const { theme } = useFormaTheme();
  const reduced = useReducedMotion();
  const titleRef = useRef<Text>(null);
  const sheet = variant === 'sheet';
  const d = theme.component.dialog;
  const s = theme.component.sheet;
  const close = () => onOpenChange(false);
  return (
    <Modal
      visible={open}
      transparent
      animationType={reduced ? 'none' : sheet ? 'slide' : 'fade'}
      onRequestClose={close}
      onShow={() => {
        if (titleRef.current) {
          AccessibilityInfo.sendAccessibilityEvent(titleRef.current, 'focus');
        }
      }}
      statusBarTranslucent
    >
      <View
        style={{
          flex: 1,
          backgroundColor: d.overlay,
          justifyContent: sheet ? 'flex-end' : 'center',
          alignItems: 'center',
          padding: sheet ? 0 : theme.space['4'],
        }}
      >
        <Pressable
          testID="forma-dialog-overlay"
          accessible={false}
          importantForAccessibility="no"
          onPress={close}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          style={{
            width: '100%',
            maxWidth: sheet ? undefined : d.maxWidth,
            backgroundColor: sheet ? s.bg : d.bg,
            padding: sheet ? s.padding : d.padding,
            borderRadius: sheet ? 0 : d.radius,
            borderTopLeftRadius: sheet ? s.radius : d.radius,
            borderTopRightRadius: sheet ? s.radius : d.radius,
            gap: theme.space['3'],
          }}
        >
          {sheet && (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                alignSelf: 'center',
                width: s.handleWidth,
                height: s.handleHeight,
                borderRadius: s.handleHeight,
                backgroundColor: s.handleColor,
              }}
            />
          )}
          <FormaText
            ref={titleRef}
            variant="heading"
            accessibilityRole="header"
          >
            {title}
          </FormaText>
          {description ? (
            <FormaText color={theme.color.textMuted}>{description}</FormaText>
          ) : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}
