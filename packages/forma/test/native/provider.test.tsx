import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { FormaProvider, getNativeTheme, useFormaTheme } from '../../src/native';

function Probe() {
  const { brand, mode, platform, theme } = useFormaTheme();
  return (
    <Text testID="probe">
      {`${brand}/${mode}/${platform}/${theme.component.button.minTarget}/${theme.color.accent}`}
    </Text>
  );
}

const probe = () => screen.getByTestId('probe').props.children;

describe('native FormaProvider', () => {
  it('uses the brand default mode when mode is omitted (pokedex: dark)', () => {
    render(
      <FormaProvider brand="pokedex" platform="android">
        <Probe />
      </FormaProvider>
    );
    const t = getNativeTheme('pokedex', 'dark', 'android');
    expect(probe()).toBe(`pokedex/dark/android/48/${t.color.accent}`);
  });

  it('defaults the platform to Platform.OS (ios under the jest preset)', () => {
    render(
      <FormaProvider brand="bookverse" mode="dark">
        <Probe />
      </FormaProvider>
    );
    expect(probe()).toBe(
      `bookverse/dark/ios/44/${getNativeTheme('bookverse', 'dark').color.accent}`
    );
  });

  it('outside a provider falls back to reservation on the current platform', () => {
    render(<Probe />);
    expect(probe()).toBe(
      `reservation/light/ios/44/${getNativeTheme('reservation', 'light').color.accent}`
    );
  });
});
