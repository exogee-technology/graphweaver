import { useCallback } from 'react';
import { Logout } from '../../logout';
import { publicClientApplication } from '../client';

export interface MicrosoftEntraLogoutProps {
	redirectTo?: string;
}

export const MicrosoftEntraLogout = ({ redirectTo }: MicrosoftEntraLogoutProps) => {
	const handleLogout = useCallback(async () => {
		// Only the login page mounts MsalProvider, which is what initialises MSAL. After a page
		// reload nothing has, and logoutRedirect would reject with uninitialized_public_client_application
		// without ending the Entra session. initialize() returns straight away if it has already run.
		await publicClientApplication.initialize();
		await publicClientApplication.logoutRedirect({ postLogoutRedirectUri: redirectTo });
	}, [redirectTo]);

	return <Logout onLogout={handleLogout} />;
};
