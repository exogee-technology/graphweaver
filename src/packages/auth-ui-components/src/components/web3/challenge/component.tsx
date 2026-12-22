import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
	type ReactNode,
} from 'react';
import { useSearchParams, useLocation } from 'wouter';
import { useMutation, useQuery } from '@apollo/client';
import { Alert, Center, Loader } from '@mantine/core';
import { Button } from '@exogee/graphweaver-ui';
import { GraphweaverLogo, localStorageAuthKey } from '@exogee/graphweaver-admin-ui-components';
import { Form, Formik } from 'formik';
import { BrowserProvider, type Eip1193Provider } from 'ethers';
import Web3Token from 'web3-token';

import { CAN_ENROL_WALLET_QUERY, ENROL_WALLET_MUTATION, VERIFY_WEB3_MUTATION } from './graphql.js';
import { formatRedirectUrl } from '../../../utils/urls.js';

import styles from './styles.module.css';

interface Form {
	code: string;
}

interface InjectedProvider extends Eip1193Provider {
	on?: (event: 'accountsChanged', listener: (accounts: string[]) => void) => void;
	removeListener?: (event: 'accountsChanged', listener: (accounts: string[]) => void) => void;
}

const expiresIn = import.meta.env.VITE_ADMIN_UI_AUTH_WEB3_TOKEN_EXPIRES_IN ?? '5m';
const domain = import.meta.env.VITE_ADMIN_UI_AUTH_WEB3_TOKEN_DOMAIN ?? 'graphweaver.com';

// Remembers that this browser has connected a wallet, so we can reconnect without prompting on the next visit.
const walletConnectedKey = 'graphweaver-web3-wallet-connected';

const getInjectedProvider = (): InjectedProvider | undefined =>
	(window as unknown as { ethereum?: InjectedProvider }).ethereum;

const getBrowserProvider = () => {
	const ethereum = getInjectedProvider();
	if (!ethereum)
		throw new Error('No browser wallet found. Please install a wallet such as MetaMask.');
	return new BrowserProvider(ethereum, 'any');
};

const signWeb3Token = async (provider: BrowserProvider, statement: string) => {
	const signer = await provider.getSigner();
	return await Web3Token.sign(async (msg: string) => await signer.signMessage(msg), {
		statement,
		domain,
		expires_in: expiresIn,
	});
};

interface WalletContextValue {
	account?: string;
	setAccount: (account?: string) => void;
}

const WalletContext = createContext<WalletContextValue>({ setAccount: () => {} });
const useWallet = () => useContext(WalletContext);

const WalletProvider = ({ children }: { children: ReactNode }) => {
	const [account, setAccountState] = useState<string | undefined>();

	const setAccount = useCallback((account?: string) => {
		if (account) localStorage.setItem(walletConnectedKey, 'true');
		else localStorage.removeItem(walletConnectedKey);
		setAccountState(account);
	}, []);

	useEffect(() => {
		const ethereum = getInjectedProvider();
		if (!ethereum) return;

		// Reconnect a previously connected wallet. eth_accounts never prompts the user.
		if (localStorage.getItem(walletConnectedKey) === 'true') {
			ethereum
				.request({ method: 'eth_accounts' })
				.then((accounts: string[]) => setAccount(accounts[0]))
				.catch(() => setAccount(undefined));
		}

		const handleAccountsChanged = (accounts: string[]) => setAccount(accounts[0]);
		ethereum.on?.('accountsChanged', handleAccountsChanged);
		return () => ethereum.removeListener?.('accountsChanged', handleAccountsChanged);
	}, [setAccount]);

	const value = useMemo(() => ({ account, setAccount }), [account, setAccount]);
	return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
};

const ConnectButton = () => {
	const { account: walletConnected, setAccount } = useWallet();
	const [registerDevice, { loading }] = useMutation<{
		result: { authToken: string };
	}>(ENROL_WALLET_MUTATION);
	const [error, setError] = useState<Error | undefined>();

	const handleOnActivate = useCallback(async () => {
		try {
			setError(undefined);
			const provider = getBrowserProvider();
			// Prompt user for account connections
			const accounts: string[] = await provider.send('eth_requestAccounts', []);
			const token = await signWeb3Token(
				provider,
				`Use my wallet to verify my identity on ${domain}.`
			);

			await registerDevice({
				variables: {
					token,
				},
			});

			setAccount(accounts[0]);
		} catch (error) {
			setError(error instanceof Error ? error : new Error(String(error)));
		}
	}, [registerDevice, setAccount]);

	if (walletConnected) return null;
	else
		return (
			<>
				<Button
					type="submit"
					onClick={() => void handleOnActivate()}
					disabled={loading}
					loading={loading}
				>
					Connect Wallet
				</Button>
				{!!error && <Alert color="red">{error.message}</Alert>}
			</>
		);
};

const VerifyButton = () => {
	const { account } = useWallet();
	const [verifySignature] = useMutation<{ result: { authToken: string } }>(VERIFY_WEB3_MUTATION);
	const [error, setError] = useState<Error | undefined>();
	const [searchParams] = useSearchParams();
	const [, setLocation] = useLocation();

	const redirectUri = searchParams.get('redirect_uri');
	if (!redirectUri) throw new Error('Missing redirect URL');

	const handleSignMessage = useCallback(async () => {
		try {
			setError(undefined);

			if (account !== undefined) {
				const token = await signWeb3Token(
					getBrowserProvider(),
					`Use my wallet to verify my identity.`
				);

				const { data } = await verifySignature({
					variables: {
						token,
					},
				});

				const authToken = data?.result.authToken;
				if (!authToken) throw new Error('Missing auth token');

				localStorage.setItem(localStorageAuthKey, authToken);

				setLocation(formatRedirectUrl(redirectUri), { replace: true });
			}
		} catch (error) {
			setError(error instanceof Error ? error : new Error(String(error)));
		}
	}, [verifySignature, setLocation, account, redirectUri]);

	// 'account' undefined means that we are not connected.
	if (!account) return null;

	return (
		<Formik<Form> initialValues={{ code: '' }} onSubmit={handleSignMessage}>
			{({ isSubmitting }) => (
				<Form className={styles.wrapper}>
					<div className={styles.titleContainerCenter}>Verify Wallet</div>
					<div className={styles.buttonContainerCenter}>
						<Button type="submit" disabled={isSubmitting} loading={isSubmitting}>
							Verify
						</Button>
					</div>
					{!!error && <Alert color="red">{error.message}</Alert>}
				</Form>
			)}
		</Formik>
	);
};

const ConnectAndVerifyButtons = () => {
	const { account } = useWallet();

	// This checks if we can register a wallet and redirects if we cant
	const walletConnected = !!account;
	const { data, loading } = useQuery<{ canEnrolWallet: boolean }>(CAN_ENROL_WALLET_QUERY, {
		skip: walletConnected,
	});

	if (!walletConnected && (!data?.canEnrolWallet || loading))
		return (
			<Center p="xl">
				<Loader />
			</Center>
		);

	return (
		<>
			<ConnectButton />
			<VerifyButton />
		</>
	);
};

export const Web3Challenge = () => {
	return (
		<WalletProvider>
			<div className={styles.wrapper}>
				<div>
					<GraphweaverLogo width="52" className={styles.logo} />
				</div>
				<ConnectAndVerifyButtons />
			</div>
		</WalletProvider>
	);
};
