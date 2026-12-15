import type { CustomPageConfiguration } from '@exogee/graphweaver-admin-ui-components';
import { WelcomePage } from './welcome-page';
import { Dashboard } from './dashboard';
import { CustomOperations } from './custom-operations';

export const customPages: CustomPageConfiguration = {
	defaultRoute: '/welcome',
	routes: () => [
		{
			path: '/welcome',
			element: <WelcomePage />,
		},
		{
			path: '/dashboard',
			element: <Dashboard />,
		},
		{
			path: '/custom-operations',
			element: <CustomOperations />,
		},
	],

	navLinks: async () => {
		return [
			{ name: 'Custom Dashboard', route: '/dashboard' },
			{ name: 'Custom Operations', route: '/custom-operations' },
		];
	},
};
