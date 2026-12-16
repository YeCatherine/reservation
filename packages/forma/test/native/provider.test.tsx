import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';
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

  it('accepts any Platform.OS: macos uses iOS targets, windows web targets', () => {
    const cases = [
      ['macos', 'ios/44'],
      ['windows', 'web/44'],
    ] as const;
    for (const [os, expected] of cases) {
      const { unmount } = render(
        <FormaProvider brand="reservation" mode="light" platform={os}>
          <Probe />
        </FormaProvider>
      );
      expect(probe()).toContain(`reservation/light/${expected}/`);
      unmount();
    }
    // Typed as Platform.OS: the README example compiles.
    const os: typeof Platform.OS = 'windows';
    render(
      <FormaProvider brand="reservation" platform={os}>
        <Probe />
      </FormaProvider>
    );
    expect(probe()).toContain('/web/44/');
  });

  it('outside a provider falls back to reservation on the current platform', () => {
    render(<Probe />);
    expect(probe()).toBe(
      `reservation/light/ios/44/${getNativeTheme('reservation', 'light').color.accent}`
    );
  });
});
