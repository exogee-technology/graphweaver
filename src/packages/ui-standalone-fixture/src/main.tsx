import '@mantine/core/styles.layer.css';
import '@mantine/dates/styles.layer.css';
import '@mantine/notifications/styles.layer.css';
import '@exogee/graphweaver-ui/styles.css';

import {
	graphweaverCssVariablesResolver,
	graphweaverTheme,
	GraphweaverUIProvider,
} from '@exogee/graphweaver-ui';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { Demo } from './demo';

// `?provider=mantine` simulates an app that already uses Mantine and only borrows our theme.
const useOwnMantineProvider =
	new URLSearchParams(window.location.search).get('provider') === 'mantine';

createRoot(document.getElementById('root') as HTMLElement).render(
	<StrictMode>
		{useOwnMantineProvider ? (
			<MantineProvider
				theme={graphweaverTheme}
				cssVariablesResolver={graphweaverCssVariablesResolver}
				defaultColorScheme="dark"
			>
				<Notifications />
				<Demo heading="Plain MantineProvider" />
			</MantineProvider>
		) : (
			<GraphweaverUIProvider>
				<Demo heading="GraphweaverUIProvider" />
			</GraphweaverUIProvider>
		)}
	</StrictMode>
);
