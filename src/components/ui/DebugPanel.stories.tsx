// create story for DebugPanel component
import type { Meta, StoryFn } from '@storybook/react';
import DebugPanel, { DebugPanelProps } from './DebugPanel';

export default {
  title: 'UI/DebugPanel',
  component: DebugPanel,
} as Meta;

const Template: StoryFn<DebugPanelProps> = (args) => <DebugPanel {...args} />;
export const Default = Template.bind({});
Default.args = {
  data: { key: 'value' },
  title: 'Debug Panel',
  expanded: false,
};
