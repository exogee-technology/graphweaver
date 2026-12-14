import React from 'react';
import { createRoot } from 'react-dom/client';
import { ApolloProvider } from '@apollo/client';
import { Link } from 'wouter';
import { apolloClient } from '@exogee/graphweaver-admin-ui-components';
import { GraphweaverUIProvider } from '@exogee/graphweaver-ui';

import { Router } from './router';

// main.css declares the cascade layer order, so it must load before any layered stylesheet.
import './main.css';
import './reset.css';
import '@mantine/core/styles.layer.css';
import '@mantine/dates/styles.layer.css';
import '@mantine/code-highlight/styles.layer.css';
import '@mantine/notifications/styles.layer.css';
import '@exogee/graphweaver-ui/styles.css';

createRoot(document.getElementById('root') as HTMLElement).render(
	<React.StrictMode>
		<GraphweaverUIProvider linkComponent={Link}>
			<ApolloProvider client={apolloClient}>
				<Router />
			</ApolloProvider>
		</GraphweaverUIProvider>
	</React.StrictMode>
);
