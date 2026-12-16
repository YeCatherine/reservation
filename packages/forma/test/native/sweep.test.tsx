/**
 * Every native component in one screen, for every brand, mode and platform:
 * touch targets, font scaling and the contrast of the text actually drawn.
 */
import { describe, expect, it } from '@jest/globals';
import { act, screen } from '@testing-library/react-native';
import { StyleSheet, Text, View } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { contrastRatio } from '../../src/tokens/contrast';
import {
  Button,
  Card,
  Checkbox,
  Chip,
  Dialog,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  LoadingState,
  OfflineBanner,
  Progress,
  Select,
  Tabs,
  ToastProvider,
  getNativeTheme,
  useFormaTheme,
  useToast,
  type ToastApi,
} from '../../src/native';
import {
  fixedHeightAroundText,
  fontScalingViolations,
  minTarget,
  renderIn,
  themes,
  touchArea,
} from './helpers';

let toast: ToastApi;
function Screen() {
  const { theme } = useFormaTheme();
  toast = useToast();
  return (
    <View style={{ backgroundColor: theme.color.canvas }}>
      {(['primary', 'secondary', 'ghost', 'danger'] as const).map((v) =>
        (['sm', 'md', 'lg'] as const).map((s) => (
          <Button key={v + s} variant={v} size={s}>{`${v} ${s}`}</Button>
        ))
      )}
      <IconButton label="Close" icon={<Text>×</Text>} size="sm" />
      <Input label="Name" hint="As on your ID" />
      <Input label="Email" error="Enter a valid email" />
      <Select
        label="Zone"
        options={[{ value: 'a', label: 'Pacific' }]}
        defaultValue="a"
      />
      <Checkbox label="Remind me" defaultChecked />
      <Chip label="Morning" selected onPress={() => {}} onRemove={() => {}} />
      <Chip label="Evening" onPress={() => {}} />
      <Tabs
        items={[
          { id: 'd', label: 'Day' },
          { id: 'w', label: 'Week' },
        ]}
      >
        {(id) => <Text style={{ color: theme.color.text }}>{id}</Text>}
      </Tabs>
      <Card onPress={() => {}} accessibilityLabel="Slot">
        <Text style={{ color: theme.color.text }}>Slot</Text>
      </Card>
      <Progress label="Upload" value={30} />
      <EmptyState title="No bookings" description="Pick a day" />
      <ErrorState
        title="Could not load"
        description="Retry later"
        onRetry={() => {}}
      />
      <LoadingState />
      <OfflineBanner online={false} />
      <Dialog
        open
        onOpenChange={() => {}}
        title="Cancel?"
        description="The slot is released."
        variant="sheet"
      >
        <Button variant="secondary">Keep</Button>
      </Dialog>
    </View>
  );
}

const interactiveRoles = new Set(['button', 'checkbox', 'tab', 'radio']);

/** Background actually painted behind a node: nearest ancestor with a colour. */
function backgroundOf(node: ReactTestInstance, canvas: string): string {
  let cur: ReactTestInstance | null = node;
  while (cur) {
    if (typeof cur.type === 'string') {
      const bg = (StyleSheet.flatten(cur.props.style) ?? {}).backgroundColor;
      if (typeof bg === 'string' && bg !== 'transparent') return bg;
    }
    cur = cur.parent;
  }
  return canvas;
}

/** Disabled or decorative (hidden) text is exempt from 1.4.3. */
function exempt(node: ReactTestInstance): boolean {
  let cur: ReactTestInstance | null = node;
  while (cur) {
    const p = cur.props;
    if (
      p.accessibilityElementsHidden ||
      p.importantForAccessibility === 'no-hide-descendants'
    )
      return true;
    if (p.accessibilityState?.disabled) return true;
    cur = cur.parent;
  }
  return false;
}

describe.each(themes)(
  'native sweep $brand/$mode/$platform',
  ({ brand, mode, platform }) => {
    it('targets, font scaling and text contrast', () => {
      renderIn(
        <ToastProvider>
          <Screen />
        </ToastProvider>,
        { brand, mode, platform }
      );
      act(() => {
        toast.show({
          title: 'Saved',
          description: 'Booking confirmed',
          tone: 'success',
          action: { label: 'View', onPress: () => {} },
        });
        toast.show({ title: 'Slot taken', tone: 'danger' });
      });
      // The composite root: toasts render as a sibling of the screen.
      const root = screen.UNSAFE_root;

      const interactive = root.findAll(
        (n) =>
          typeof n.type === 'string' &&
          interactiveRoles.has(n.props.accessibilityRole) &&
          n.props.accessible !== false
      );
      // 12 buttons, icon button, select, checkbox, 3 chip buttons, 2 tabs, card,
      // retry, sheet Close, dialog button, toast action and 2 dismiss buttons.
      expect(interactive).toHaveLength(27);
      const small = interactive
        .map((n) => ({
          name: n.props.accessibilityLabel ?? String(n.props.accessibilityRole),
          area: touchArea(n),
        }))
        .filter(
          ({ area }) =>
            area.height < minTarget[platform] ||
            (area.width !== undefined && area.width < minTarget[platform])
        );
      expect(small).toEqual([]);

      expect(fontScalingViolations(root)).toEqual([]);
      expect(fixedHeightAroundText(root)).toEqual([]);

      const canvas = getNativeTheme(brand, mode, platform).color.canvas;
      const texts = root.findAll((n) => (n.type as unknown) === 'Text');
      expect(texts.length).toBeGreaterThan(40);
      const failures: string[] = [];
      for (const node of texts) {
        if (exempt(node)) continue;
        const color = (StyleSheet.flatten(node.props.style) ?? {}).color;
        // Without a colour RN draws black, whatever the theme.
        if (typeof color !== 'string') {
          failures.push(`${String(node.props.children)} has no colour`);
          continue;
        }
        const ratio = contrastRatio(color, backgroundOf(node.parent!, canvas));
        if (ratio < 4.5)
          failures.push(
            `${String(node.props.children)} ${color} ${ratio.toFixed(2)}`
          );
      }
      expect(failures).toEqual([]);
      expect(screen.getByText('Booking confirmed')).toBeTruthy();
    });
  }
);
