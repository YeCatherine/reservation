import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Checkbox, Chip, Tabs } from '../../src/native';
import {
  byRole,
  fixedHeightAroundText,
  fontScalingViolations,
  minTarget,
  renderIn,
  themes,
  touchArea,
} from './helpers';

const tabs = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month', disabled: true },
];

describe('native Checkbox', () => {
  it('is a checkbox named by its label that toggles (uncontrolled)', () => {
    const onCheckedChange = jest.fn();
    renderIn(<Checkbox label="Remind me" onCheckedChange={onCheckedChange} />);
    const box = screen.getByRole('checkbox', { name: 'Remind me' });
    expect(box.props.accessibilityState).toMatchObject({ checked: false });
    fireEvent.press(box);
    expect(onCheckedChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('checkbox').props.accessibilityState).toMatchObject(
      { checked: true }
    );
  });

  it('controlled: stays as the prop says', () => {
    const onCheckedChange = jest.fn();
    renderIn(
      <Checkbox label="A" checked={false} onCheckedChange={onCheckedChange} />
    );
    fireEvent.press(screen.getByRole('checkbox'));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole('checkbox').props.accessibilityState).toMatchObject(
      { checked: false }
    );
  });

  it('indeterminate is announced as mixed; disabled ignores presses', () => {
    const onCheckedChange = jest.fn();
    renderIn(
      <Checkbox
        label="All"
        indeterminate
        disabled
        onCheckedChange={onCheckedChange}
      />
    );
    const box = screen.getByRole('checkbox', { name: 'All' });
    expect(box.props.accessibilityState).toMatchObject({
      checked: 'mixed',
      disabled: true,
    });
    fireEvent.press(box);
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});

describe('native Chip', () => {
  it('toggle chip announces selection; remove button is labelled', () => {
    const onPress = jest.fn();
    const onRemove = jest.fn();
    renderIn(
      <Chip
        label="Morning"
        selected
        onPress={onPress}
        onRemove={onRemove}
        icon={<Text>☀</Text>}
      />
    );
    const chip = screen.getByRole('button', { name: 'Morning' });
    expect(chip.props.accessibilityState).toMatchObject({ selected: true });
    fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'Remove Morning' }));
    expect(onRemove).toHaveBeenCalled();
    expect(screen.queryByText('☀')).toBeNull();
  });

  it.each(themes)(
    'real target boxes, no slop, remove is a separate square: $brand/$mode/$platform',
    ({ brand, mode, platform }) => {
      renderIn(
        <Chip label="Morning" onPress={() => {}} onRemove={() => {}} />,
        { brand, mode, platform }
      );
      const toggle = screen.getByRole('button', { name: 'Morning' });
      const remove = screen.getByRole('button', { name: 'Remove Morning' });
      for (const node of [toggle, remove]) {
        // No hitSlop: it would overlap the sibling or leave the parent.
        expect(node.props.hitSlop).toBeUndefined();
        expect(
          StyleSheet.flatten(node.props.style).minHeight
        ).toBeGreaterThanOrEqual(minTarget[platform]);
      }
      const square = StyleSheet.flatten(remove.props.style);
      expect(square.minWidth).toBeGreaterThanOrEqual(minTarget[platform]);
      expect(square.minWidth).toBe(square.minHeight);
    }
  );

  it('static chip is plain text, not a button', () => {
    renderIn(<Chip label="Booked" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Booked')).toBeTruthy();
  });
});

describe('native Tabs', () => {
  it('tablist with selected/disabled tabs; pressing selects and renders the panel', () => {
    const onValueChange = jest.fn();
    renderIn(
      <Tabs label="Views" items={tabs} onValueChange={onValueChange}>
        {(id) => <Text>Panel {id}</Text>}
      </Tabs>
    );
    expect(byRole('tablist')[0].props.accessibilityLabel).toBe('Views');
    const day = screen.getByRole('tab', { name: 'Day' });
    expect(day.props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByText('Panel day')).toBeTruthy();
    fireEvent.press(screen.getByRole('tab', { name: 'Week' }));
    expect(onValueChange).toHaveBeenCalledWith('week');
    expect(
      screen.getByRole('tab', { name: 'Week' }).props.accessibilityState
    ).toMatchObject({ selected: true });
    expect(screen.getByText('Panel week')).toBeTruthy();
    const month = screen.getByRole('tab', { name: 'Month' });
    expect(month.props.accessibilityState).toMatchObject({
      disabled: true,
      selected: false,
    });
    fireEvent.press(month);
    expect(onValueChange).not.toHaveBeenCalledWith('month');
  });

  it('a disabled or unknown value falls back to the first enabled tab', () => {
    renderIn(
      <Tabs items={tabs} value="month">
        {(id) => <Text>Panel {id}</Text>}
      </Tabs>
    );
    expect(
      screen.getByRole('tab', { name: 'Day' }).props.accessibilityState
    ).toMatchObject({ selected: true });
  });
});

describe('Tabs targets', () => {
  it.each(themes)(
    'each tab is at least the platform minimum without slop: $brand/$mode/$platform',
    ({ brand, mode, platform }) => {
      renderIn(<Tabs items={tabs}>{(id) => <Text>{id}</Text>}</Tabs>, {
        brand,
        mode,
        platform,
      });
      for (const tab of screen.getAllByRole('tab')) {
        expect(tab.props.hitSlop).toBeUndefined();
        expect(
          StyleSheet.flatten(tab.props.style).minHeight
        ).toBeGreaterThanOrEqual(minTarget[platform]);
      }
    }
  );
});

describe('touchArea (test helper) honours the parent box', () => {
  it('slop beyond a row parent does not count', () => {
    const { root } = renderIn(
      <View style={{ flexDirection: 'row' }}>
        <Pressable
          accessibilityRole="button"
          hitSlop={{ top: 8, bottom: 8 }}
          style={{ minHeight: 32 }}
        />
      </View>
    );
    expect(touchArea(screen.getByRole('button')).height).toBe(32);
    expect(root).toBeTruthy();
  });

  it('slop inside a parent with room counts', () => {
    renderIn(
      <View style={{ flexDirection: 'row', minHeight: 48 }}>
        <Pressable
          accessibilityRole="button"
          hitSlop={{ top: 8, bottom: 8 }}
          style={{ minHeight: 32 }}
        />
      </View>
    );
    expect(touchArea(screen.getByRole('button')).height).toBe(48);
  });
});

describe('touch targets and font scaling', () => {
  it.each(themes)(
    'checkbox, chip and tabs: $brand/$mode/$platform',
    ({ brand, mode, platform }) => {
      const { root } = renderIn(
        <>
          <Checkbox label="Remind me" />
          <Chip label="Morning" onPress={() => {}} onRemove={() => {}} />
          <Tabs items={tabs}>{(id) => <Text>{id}</Text>}</Tabs>
        </>,
        { brand, mode, platform }
      );
      const targets = [
        ...screen.getAllByRole('checkbox'),
        ...screen.getAllByRole('button'),
        ...screen.getAllByRole('tab'),
      ];
      expect(targets).toHaveLength(6);
      for (const node of targets) {
        const area = touchArea(node);
        expect(area.height).toBeGreaterThanOrEqual(minTarget[platform]);
        if (area.width !== undefined)
          expect(area.width).toBeGreaterThanOrEqual(minTarget[platform]);
      }
      expect(fontScalingViolations(root)).toEqual([]);
      expect(fixedHeightAroundText(root)).toEqual([]);
    }
  );
});
