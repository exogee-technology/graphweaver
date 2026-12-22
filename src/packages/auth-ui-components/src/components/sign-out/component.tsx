import { PrimaryAuthMethod } from '../../types.js';
import { Auth0Logout } from '../auth-zero/index.js';
import { Logout } from '../logout/index.js';
import { OktaLogout } from '../okta/index.js';

export const SignOut = () => {
	try {
		const config = import.meta.env.VITE_GRAPHWEAVER_CONFIG;
		if (!config.auth) return null;

		if (config.auth.primaryMethods.includes(PrimaryAuthMethod.AUTH_ZERO)) {
			return <Auth0Logout redirectTo={`${window.location.origin}/auth/login`} />;
		}
		if (config.auth.primaryMethods.includes(PrimaryAuthMethod.OKTA)) {
			return <OktaLogout />;
		}
		return <Logout />;
	} catch (error) {
		console.error('Failed to load configuration:', error);
		return null;
	}
};
