// main.css declares the cascade layer order, so it must load before any layered stylesheet.
import './main.css';
import '@mantine/core/styles.layer.css';
import '@mantine/dates/styles.layer.css';
import '@mantine/code-highlight/styles.layer.css';
import '@mantine/notifications/styles.layer.css';
import '@exogee/graphweaver-ui/styles.css';

import type { Preview } from '@storybook/react-vite';
import { GraphweaverUIProvider } from '@exogee/graphweaver-ui';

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
