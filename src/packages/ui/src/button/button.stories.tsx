import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { Button } from './button';

const meta = {
	title: 'Inputs/Button',
	component: Button,
	parameters: { layout: 'centered' },
	argTypes: {
		disabled: { control: 'boolean' },
		loading: { control: 'boolean' },
		children: { control: 'text' },
		variant: { control: 'select', options: ['filled', 'default', 'light', 'outline', 'subtle'] },
	},
	args: { onClick: fn(), children: 'Click me!' },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Secondary: Story = { args: { variant: 'default' } };

export const Disabled: Story = { args: { disabled: true } };

export const Loading: Story = { args: { loading: true } };

/** With `href` the button renders as a link, using the router given to `GraphweaverUIProvider`. */
export const AsLink: Story = { args: { href: '#somewhere', children: 'Go somewhere' } };
