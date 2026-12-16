import type { Meta, StoryObj } from '@storybook/react';
import { brands, modes } from '../tokens/semantic';
import { FormaProvider, ToastProvider } from '../src/web';
import { Gallery } from './Gallery';

const meta: Meta = {
  title: 'Forma/Gallery',
  parameters: { layout: 'fullscreen' },
};
export default meta;

/** All primitives in the brand and mode chosen in the toolbar. */
export const Themed: StoryObj = {
  render: () => <Gallery />,
};

/**
 * The same components in every brand × mode at once, ignoring the toolbar.
 * Accessible names carry the theme so they stay unique on the page.
 */
export const Matrix: StoryObj = {
  parameters: { forma: 'none' },
  render: () => (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      }}
    >
      {brands.flatMap((brand) =>
        modes.map((mode) => (
          <FormaProvider
            key={`${brand}-${mode}`}
            brand={brand}
            mode={mode}
            style={{ padding: 24 }}
            aria-label={`${brand} ${mode}`}
            role="region"
          >
            <ToastProvider>
              <h2 style={{ marginTop: 0 }}>
                {brand} / {mode}
              </h2>
              <Gallery idPrefix={`${brand} ${mode} `} />
            </ToastProvider>
          </FormaProvider>
        ))
      )}
    </div>
  ),
};
