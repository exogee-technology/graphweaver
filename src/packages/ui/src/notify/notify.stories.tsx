import type { Meta, StoryObj } from '@storybook/react-vite';
import { Group } from '@mantine/core';

import { Button } from '../button';
import { notify } from './notify';

const meta = {
	title: 'Feedback/notify',
	parameters: { layout: 'centered' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Variants: Story = {
	render: () => (
		<Group>
			<Button onClick={() => notify.success('Entity saved')}>Success</Button>
			<Button variant="default" onClick={() => notify.info('Export started')}>
				Info
			</Button>
			<Button color="red" onClick={() => notify.error('Could not save the entity')}>
				Error
			</Button>
		</Group>
	),
};
