import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Button, IconButton, getNativeTheme } from '../../src/native';
import {
  fixedHeightAroundText,
  fontScalingViolations,
  minTarget,
  renderIn,
  themes,
  touchArea,
} from './helpers';

const sizes = ['sm', 'md', 'lg'] as const;

describe('native Button', () => {
  it('is a button named by its label and calls onPress', () => {
    const onPress = jest.fn();
    renderIn(<Button onPress={onPress}>Book slot</Button>);
    const button = screen.getByRole('button', { name: 'Book slot' });
    fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('disabled: announced as disabled and ignores presses', () => {
    const onPress = jest.fn();
    renderIn(
      <Button disabled onPress={onPress}>
        Book
      </Button>
    );
    const button = screen.getByRole('button', { name: 'Book' });
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('loading: busy, ignores presses, keeps full label contrast', () => {
    const onPress = jest.fn();
    renderIn(
      <Button loading onPress={onPress}>
        Saving
      </Button>
    );
    const button = screen.getByRole('button', { name: 'Saving' });
    expect(button.props.accessibilityState).toMatchObject({
      busy: true,
      disabled: true,
    });
    fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
    expect(button.props.style.opacity).toBe(1);
  });

  it('hides decorative icons from screen readers', () => {
    renderIn(<Button iconStart={<Text>★</Text>}>Save</Button>);
    expect(screen.queryByText('★')).toBeNull();
    expect(screen.getByText('★', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  });

  it.each(themes)(
    'touch target ≥ platform minimum for every size: $brand/$mode/$platform',
    ({ brand, mode, platform }) => {
      for (const size of sizes) {
        const { unmount } = renderIn(<Button size={size}>Go</Button>, {
          brand,
          mode,
          platform,
        });
        const area = touchArea(screen.getByRole('button'));
        expect(area.height).toBeGreaterThanOrEqual(minTarget[platform]);
        // Visual height is the token height, not the target.
        expect(area.style.minHeight).toBe(
          getNativeTheme(brand, mode, platform).component.button.height[size]
        );
        unmount();
      }
    }
  );

  it('Android sm/md get hitSlop to 48dp; iOS md needs none', () => {
    renderIn(<Button size="sm">A</Button>, { platform: 'android' });
    expect(touchArea(screen.getByRole('button')).slop).toEqual({
      top: 6,
      bottom: 6,
      left: 0,
      right: 0,
    });
    screen.unmount();
    renderIn(<Button size="md">B</Button>, { platform: 'android' });
    expect(touchArea(screen.getByRole('button')).slop).toEqual({
      top: 2,
      bottom: 2,
      left: 0,
      right: 0,
    });
    screen.unmount();
    renderIn(<Button size="md">C</Button>, { platform: 'ios' });
    expect(
      screen.getByRole('button').props.hitSlop ?? undefined
    ).toBeUndefined();
  });

  it('font scaling: label scales, no fixed height or lineHeight around it', () => {
    renderIn(
      <Button size="sm">A longer label that wraps at 200% text size</Button>
    );
    const button = screen.getByRole('button');
    expect(fontScalingViolations(button)).toEqual([]);
    expect(fixedHeightAroundText(button)).toEqual([]);
  });

  it('uses the theme colours of the variant', () => {
    renderIn(<Button variant="primary">P</Button>, {
      brand: 'pokedex',
      mode: 'dark',
    });
    const t = getNativeTheme('pokedex', 'dark', 'ios').component.button.primary;
    expect(screen.getByRole('button').props.style.backgroundColor).toBe(t.bg);
    expect(screen.getByText('P').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ color: t.fg })])
    );
  });
});

describe('native IconButton', () => {
  it('is named by label, not by its icon', () => {
    renderIn(<IconButton label="Close dialog" icon={<Text>×</Text>} />);
    expect(screen.getByRole('button', { name: 'Close dialog' })).toBeTruthy();
    expect(screen.queryByText('×')).toBeNull();
  });

  it.each(themes)(
    'touch target ≥ minimum in both axes: $brand/$mode/$platform',
    ({ brand, mode, platform }) => {
      for (const size of sizes) {
        const { unmount } = renderIn(
          <IconButton size={size} label="x" icon={<Text>x</Text>} />,
          { brand, mode, platform }
        );
        const area = touchArea(screen.getByRole('button', { name: 'x' }));
        expect(area.height).toBeGreaterThanOrEqual(minTarget[platform]);
        expect(area.width).toBeGreaterThanOrEqual(minTarget[platform]);
        unmount();
      }
    }
  );
});
