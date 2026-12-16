import type { Decorator } from '@storybook/react';
import { brands, modes, type Brand, type Mode } from '../tokens/semantic';
import { FormaProvider, ToastProvider } from '../src/web';

/** Toolbar globals that drive the Forma theme in every Forma story. */
export const formaGlobalTypes = {
  formaBrand: {
    description: 'Forma brand',
    defaultValue: 'reservation',
    toolbar: {
      title: 'Brand',
      icon: 'paintbrush',
      items: brands.map((brand) => ({ value: brand, title: brand })),
      dynamicTitle: true,
    },
  },
  formaMode: {
    description: 'Forma colour mode',
    defaultValue: 'light',
    toolbar: {
      title: 'Mode',
      icon: 'mirror',
      items: modes.map((mode) => ({ value: mode, title: mode })),
      dynamicTitle: true,
    },
  },
};

/**
 * Wraps Forma stories in the brand and mode chosen in the toolbar (or via
 * ?globals=formaBrand:pokedex;formaMode:dark). Other stories are untouched.
 * Stories that render their own providers set parameters.forma = 'none'.
 */
export const withFormaTheme: Decorator = (Story, context) => {
  if (
    !context.title.startsWith('Forma/') ||
    context.parameters.forma === 'none'
  ) {
    return <Story />;
  }
  const brand = (context.globals.formaBrand ?? 'reservation') as Brand;
  const mode = (context.globals.formaMode ?? 'light') as Mode;
  return (
    <FormaProvider
      brand={brand}
      mode={mode}
      style={{ minHeight: '100vh', padding: 24 }}
    >
      <ToastProvider>
        <Story />
      </ToastProvider>
    </FormaProvider>
  );
};
