import type { Preview } from '@storybook/react';
// Forma: generated tokens (npm -w @forma/ui run build:tokens) + component styles.
import '../packages/forma/dist/tokens.css';
import '../packages/forma/src/web/styles.css';
import {
  formaGlobalTypes,
  withFormaTheme,
} from '../packages/forma/stories/theme';

const preview: Preview = {
  //👇 Enables auto-generated documentation for all stories
  tags: ['autodocs'],
  globalTypes: formaGlobalTypes,
  decorators: [withFormaTheme],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
};

export default preview;
