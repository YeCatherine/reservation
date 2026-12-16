import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { useState } from 'react';
import { Input, Select, getNativeTheme } from '../../src/native';
import {
  byRole,
  fixedHeightAroundText,
  fontScalingViolations,
  minTarget,
  renderIn,
  themes,
  touchArea,
} from './helpers';

const options = [
  { value: 'pst', label: 'Pacific' },
  { value: 'est', label: 'Eastern' },
  { value: 'utc', label: 'UTC', disabled: true },
];

describe('native Input', () => {
  it('is labelled, reports text and exposes the hint', () => {
    const onChangeText = jest.fn();
    renderIn(
      <Input
        label="Email"
        hint="Work address"
        type="email"
        onChangeText={onChangeText}
      />
    );
    const field = screen.getByLabelText('Email');
    expect(field.props.accessibilityHint).toBe('Work address');
    expect(field.props.keyboardType).toBe('email-address');
    expect(field.props.autoCapitalize).toBe('none');
    fireEvent.changeText(field, 'a@b.test');
    expect(onChangeText).toHaveBeenCalledWith('a@b.test');
  });

  it('error replaces the hint, is announced and colours the border', () => {
    renderIn(
      <Input label="Email" hint="Work address" error="Enter a valid email" />
    );
    const field = screen.getByLabelText('Email');
    expect(field.props.accessibilityHint).toBe('Error: Enter a valid email');
    const alert = screen.getByRole('alert');
    expect(alert.props.accessibilityLiveRegion).toBe('polite');
    expect(screen.queryByText('Work address')).toBeNull();
    expect(field.props.style.borderColor).toBe(
      getNativeTheme('reservation', 'light', 'ios').component.input.borderError
    );
  });

  it('disabled: not editable and announced', () => {
    renderIn(<Input label="Name" disabled />);
    const field = screen.getByLabelText('Name');
    expect(field.props.editable).toBe(false);
    expect(field.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('password hides text', () => {
    renderIn(<Input label="Password" type="password" />);
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true);
  });

  it.each(themes)(
    'touch target and font scaling: $brand/$mode/$platform',
    ({ brand, mode, platform }) => {
      const { root } = renderIn(<Input label="Name" hint="As on your ID" />, {
        brand,
        mode,
        platform,
      });
      expect(
        touchArea(screen.getByLabelText('Name')).height
      ).toBeGreaterThanOrEqual(minTarget[platform]);
      expect(fontScalingViolations(root)).toEqual([]);
      expect(fixedHeightAroundText(root)).toEqual([]);
    }
  );
});

describe('native Select', () => {
  it('button announces label and current value; opens radio options', () => {
    renderIn(<Select label="Time zone" options={options} defaultValue="pst" />);
    const trigger = screen.getByRole('button', { name: 'Time zone' });
    expect(trigger.props.accessibilityValue).toEqual({ text: 'Pacific' });
    expect(screen.queryByRole('radio')).toBeNull();
    fireEvent.press(trigger);
    // Group containers stay non-accessible so screen readers reach each radio.
    const [group] = byRole('radiogroup');
    expect(group.props.accessibilityLabel).toBe('Time zone');
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(radios[0].props.accessibilityState).toMatchObject({ checked: true });
    expect(radios[2].props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('choosing an option updates the value, calls back and closes', () => {
    const onValueChange = jest.fn();
    renderIn(
      <Select
        label="Time zone"
        options={options}
        defaultValue="pst"
        onValueChange={onValueChange}
      />
    );
    fireEvent.press(screen.getByRole('button', { name: 'Time zone' }));
    fireEvent.press(screen.getByRole('radio', { name: 'Eastern' }));
    expect(onValueChange).toHaveBeenCalledWith('est');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(
      screen.getByRole('button', { name: 'Time zone' }).props.accessibilityValue
    ).toEqual({ text: 'Eastern' });
  });

  it('disabled options cannot be chosen', () => {
    const onValueChange = jest.fn();
    renderIn(
      <Select label="Zone" options={options} onValueChange={onValueChange} />
    );
    fireEvent.press(screen.getByRole('button', { name: 'Zone' }));
    fireEvent.press(screen.getByRole('radio', { name: 'UTC' }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('controlled: follows the value prop', () => {
    function Controlled() {
      const [v, setV] = useState('pst');
      return (
        <Select label="Zone" options={options} value={v} onValueChange={setV} />
      );
    }
    renderIn(<Controlled />);
    fireEvent.press(screen.getByRole('button', { name: 'Zone' }));
    act(() => {
      fireEvent.press(screen.getByRole('radio', { name: 'Eastern' }));
    });
    expect(
      screen.getByRole('button', { name: 'Zone' }).props.accessibilityValue
    ).toEqual({ text: 'Eastern' });
  });

  it('error is announced and exposed as the hint', () => {
    renderIn(<Select label="Zone" options={options} error="Pick a zone" />);
    expect(
      screen.getByRole('button', { name: 'Zone' }).props.accessibilityHint
    ).toBe('Error: Pick a zone');
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it.each(themes)(
    'trigger and options meet the touch target: $brand/$mode/$platform',
    ({ brand, mode, platform }) => {
      const { root } = renderIn(
        <Select label="Zone" options={options} defaultValue="pst" />,
        { brand, mode, platform }
      );
      fireEvent.press(screen.getByRole('button', { name: 'Zone' }));
      for (const node of [
        screen.getByRole('button', { name: 'Zone' }),
        ...screen.getAllByRole('radio'),
      ]) {
        expect(touchArea(node).height).toBeGreaterThanOrEqual(
          minTarget[platform]
        );
      }
      expect(fontScalingViolations(root)).toEqual([]);
      expect(fixedHeightAroundText(root)).toEqual([]);
    }
  );
});
