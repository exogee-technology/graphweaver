import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@exogee/graphweaver-ui';
import {
	localStorageAuthKey,
	localStorageRefreshTokenKey,
} from '@exogee/graphweaver-admin-ui-components';
import { useLocation } from 'wouter';
import { MsalProvider, useMsal } from '@azure/msal-react';
import {
	AuthenticationResult,
	AuthError,
	InteractionStatus,
	RedirectRequest,
} from '@azure/msal-browser';
import { getPublicClientApplication } from '../client.js';

const scopes = import.meta.env.VITE_MICROSOFT_ENTRA_SCOPES
	? import.meta.env.VITE_MICROSOFT_ENTRA_SCOPES.split(' ')
	: ['openid', 'email'];

const loginRequest: RedirectRequest = {
	scopes,
	// The 'select_account' prompt value will ensure the user can select which account they want to sign in to, and
	// when they log out they won't be transparently logged back in without asking. It does not force them to re-enter
	// their credentials like prompt: 'login' would. If there's a better value for this setting, we'd be happy to
	// consider it, but as far as we can tell this is the only way to get the logout function to behave as a user
	// would expect it to. If we allow silent login, then when they log out, they go back to "not authed" which then
	// redirects them back to the Entra login page, which then silently logs them back in, which feels like you can't log out.
	//
	// Supported values: https://learn.microsoft.com/en-us/entra/identity-platform/msal-js-prompt-behavior
	// Issue with the logout behaviour: https://github.com/AzureAD/microsoft-authentication-library-for-js/issues/2547
	prompt: 'select_account',
};

// MSAL memoises handleRedirectPromise() for the life of the page, so if this page is mounted again
// without a reload it hands back the same result. Remember which results we've already used so we
// never store a stale token a second time.
const consumedResults = new WeakSet<AuthenticationResult>();

// Since MSAL Browser v5, errors raised by MSAL itself carry only a link to MSAL's docs instead of a
// description, so build something a person can read. Errors from Entra still carry Entra's own
// description (AADSTS...), which we show as is.
const describeError = (error: unknown) => {
	if (error instanceof AuthError) {
		const isGenericMessage =
			!error.errorMessage || error.errorMessage.startsWith('See https://aka.ms/msal.js.errors');
		if (!isGenericMessage) return error.errorMessage;
		return `Sign in failed (${error.errorCode}). For details see https://aka.ms/msal.js.errors#${error.errorCode}`;
	}
	return error instanceof Error ? error.message : 'Sign in failed.';
};

const storeTokens = (result: AuthenticationResult) => {
	localStorage.setItem(localStorageAuthKey, result.accessToken);

	// Extract and save the refresh token from MSAL's cache before clearing it.
	// MSAL stores refresh tokens in sessionStorage with keys containing 'refreshtoken'
	// (msal.3|<account>|<environment>|refreshtoken|... as of MSAL Browser v5).
	// The token value is stored in the 'secret' property of the cache entry.
	const refreshTokenKey = Object.keys(sessionStorage).find(
		(k) => k.toLowerCase().includes('refreshtoken') && k.startsWith('msal.')
	);
	if (refreshTokenKey) {
		try {
			const refreshTokenData = JSON.parse(sessionStorage.getItem(refreshTokenKey) || '{}');
			if (refreshTokenData.secret) {
				localStorage.setItem(localStorageRefreshTokenKey, refreshTokenData.secret);
			} else {
				console.warn(
					'MSAL refresh token cache entry found but no secret property. Keys:',
					Object.keys(refreshTokenData)
				);
			}
		} catch {
			// If we can't parse the refresh token, continue without it
			console.warn('Could not extract refresh token from MSAL cache');
		}
	} else {
		console.warn(
			'No MSAL refresh token found in sessionStorage. Available msal keys:',
			Object.keys(sessionStorage).filter((k) => k.startsWith('msal.'))
		);
	}

	// Remove all msal.* values from sessionStorage to make sure we're the
	// owners of the logged in state. We don't give a rats about your cached
	// state anymore Microsoft.
	const msalKeys = Object.keys(sessionStorage).filter((k) => k.startsWith('msal.'));
	msalKeys.forEach((key) => sessionStorage.removeItem(key));
};

const MicrosoftEntraInner = () => {
	const [, setLocation] = useLocation();
	const { instance, inProgress } = useMsal();
	const [error, setError] = useState<string | undefined>();
	const loginStarted = useRef(false);

	const login = useCallback(async () => {
		try {
			await instance.loginRedirect(loginRequest);
		} catch (error: unknown) {
			// "interaction_in_progress" is expected if a redirect is already under way (for example a
			// second call while the first navigation is happening). Everything works fine, so there's
			// no reason to trouble the user with it.
			if (error instanceof AuthError && error.errorCode === 'interaction_in_progress') {
				console.warn('Received interaction in progress error from MSAL, ignoring...');
				return;
			}
			// Since MSAL Browser v5, pressing Back on Entra's page restores this page from the browser's
			// back/forward cache and rejects with "user_cancelled". They chose to come back, so just
			// leave them with the Login button rather than telling them sign in failed.
			if (error instanceof AuthError && error.errorCode === 'user_cancelled') {
				console.warn('User navigated back from Microsoft Entra, waiting for them to log in.');
				return;
			}
			console.error(error);
			setError(describeError(error));
		}
	}, [instance]);

	useEffect(() => {
		// MsalProvider initialises MSAL and processes any redirect response first. Until it has
		// finished, MSAL's APIs can't be called.
		if (inProgress !== InteractionStatus.None) return;

		let cancelled = false;

		// We deliberately don't use useMsalAuthentication here. Since MSAL React v5 that hook only
		// returns a result after a redirect if an active account has been set, and it then makes an
		// extra acquireTokenSilent call, which can fall back to a hidden iframe that needs a
		// redirect bridge page. The redirect response itself is all we need.
		instance
			.handleRedirectPromise()
			.then((result) => {
				if (cancelled) return;

				if (result?.accessToken && !consumedResults.has(result)) {
					// The user is coming back from a successful authentication redirect.
					consumedResults.add(result);
					storeTokens(result);

					// Then off we go.
					setLocation('/');
					return;
				}

				// They're just landing on the page, so send them to Entra.
				if (!loginStarted.current) {
					loginStarted.current = true;
					void login();
				}
			})
			.catch((error: unknown) => {
				// They've come back from Entra with an error (for example they cancelled). Show it and
				// let them try again with the button.
				if (cancelled) return;
				console.error(error);
				setError(describeError(error));
			});

		return () => {
			cancelled = true;
		};
	}, [inProgress, instance, login, setLocation]);

	return (
		<div>
			{error && <div>{error}</div>}
			<Button onClick={() => void login()}>Login</Button>
		</div>
	);
};

export const MicrosoftEntra = () => {
	return (
		<MsalProvider instance={getPublicClientApplication()}>
			<MicrosoftEntraInner />
		</MsalProvider>
	);
};
