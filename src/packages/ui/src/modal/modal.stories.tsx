import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { Button } from '../button';
import { Modal } from './modal';

const meta = {
	title: 'Overlays/Modal',
	component: Modal,
	parameters: { layout: 'centered' },
	args: { opened: false, onClose: () => {}, title: 'Delete entity' },
} satisfies Meta<typeof Modal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithFooter: Story = {
	render: (args) => {
		const [opened, setOpened] = useState(false);
		const close = () => setOpened(false);
		return (
			<>
				<Button onClick={() => setOpened(true)}>Open modal</Button>
				<Modal
					{...args}
					opened={opened}
					onClose={close}
					footer={
						<>
							<Button variant="default" onClick={close}>
								Cancel
							</Button>
							<Button color="red" onClick={close}>
								Delete
							</Button>
						</>
					}
				>
					Are you sure you want to delete this entity?
				</Modal>
			</>
		);
	},
};
