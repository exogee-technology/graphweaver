import '@mantine/core/styles.layer.css';
import '@mantine/dates/styles.layer.css';
import '@mantine/notifications/styles.layer.css';

import type { Preview } from '@storybook/react-vite';

import { GraphweaverUIProvider } from '../src/provider';
import theme from './theme';

const preview: Preview = {
	decorators: [
		(Story) => (
			<GraphweaverUIProvider>
				<Story />
			</GraphweaverUIProvider>
		),
	],
	parameters: {
		controls: {
			matchers: {
				color: /(background|color)$/i,
				date: /Date$/i,
			},
		},
		docs: {
			theme,
		},
	},
};

export default preview;
