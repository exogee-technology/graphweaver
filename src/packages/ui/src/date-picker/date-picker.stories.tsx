import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { DatePicker, type DateRangeValue } from './date-picker';

const meta = {
	title: 'Inputs/DatePicker',
	component: DatePicker,
	parameters: { layout: 'padded' },
} as Meta<typeof DatePicker>;

export default meta;
// Typed against the component so args are partial: each story's render supplies value and onChange.
type Story = StoryObj<typeof DatePicker>;

export const Single: Story = {
	args: { label: 'Due date', placeholder: 'Pick a date', clearable: true },
	render: (args) => {
		const [value, setValue] = useState<string | null>(null);
		return <DatePicker {...args} range={false} value={value} onChange={setValue} />;
	},
};

export const Range: Story = {
	args: { label: 'Created between', placeholder: 'Pick dates' },
	render: (args) => {
		const [value, setValue] = useState<DateRangeValue>([null, null]);
		return <DatePicker {...args} range value={value} onChange={setValue} />;
	},
};

export const RangeWithTime: Story = {
	args: { label: 'Updated between', placeholder: 'Pick dates and times', withTime: true },
	render: (args) => {
		const [value, setValue] = useState<DateRangeValue>([null, null]);
		return <DatePicker {...args} range value={value} onChange={setValue} />;
	},
};
