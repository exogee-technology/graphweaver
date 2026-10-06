import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { ComboBox } from './combo-box';
import type { ComboBoxOption, LoadOptions } from './types';

const people: ComboBoxOption[] = Array.from({ length: 200 }, (_, index) => ({
	value: String(index + 1),
	label: `Person ${index + 1}`,
}));

const loadPeople: LoadOptions = ({ page, search, signal }) =>
	new Promise((resolve, reject) => {
		const timer = setTimeout(() => {
			const matches = people.filter((person) =>
				person.label.toLowerCase().includes(search.toLowerCase())
			);
			resolve(matches.slice((page - 1) * 20, page * 20));
		}, 300);
		signal.addEventListener('abort', () => {
			clearTimeout(timer);
			reject(new DOMException('Aborted', 'AbortError'));
		});
	});

const meta = {
	title: 'Inputs/ComboBox',
	component: ComboBox,
	parameters: { layout: 'padded' },
} as Meta<typeof ComboBox<string>>;

export default meta;
// Typed against the component so args are partial: each story's render supplies value and onChange.
type Story = StoryObj<typeof ComboBox<string>>;

export const Single: Story = {
	args: { label: 'Owner', placeholder: 'Pick a person', options: people.slice(0, 10) },
	render: (args) => {
		const [value, setValue] = useState<ComboBoxOption | null>(null);
		return <ComboBox {...args} multiple={false} clearable value={value} onChange={setValue} />;
	},
};

export const Multiple: Story = {
	args: { label: 'Tags', placeholder: 'Pick tags', options: people.slice(0, 10) },
	render: (args) => {
		const [value, setValue] = useState<ComboBoxOption[]>([]);
		return <ComboBox {...args} multiple value={value} onChange={setValue} />;
	},
};

/** Options come from `loadOptions` a page at a time; scroll to the bottom of the list to load more. */
export const AsyncPaged: Story = {
	args: { label: 'Owner', placeholder: 'Search 200 people', loadOptions: loadPeople },
	render: (args) => {
		const [value, setValue] = useState<ComboBoxOption | null>(null);
		return <ComboBox {...args} multiple={false} clearable value={value} onChange={setValue} />;
	},
};
