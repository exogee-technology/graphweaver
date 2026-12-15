import { AuthenticationError, ForbiddenError } from '../../graphql-errors.js';
import { logger, safeErrorLog } from '@exogee/logger';
import Web3Token from 'web3-token';
import ms, { StringValue } from 'ms';

import {
	AccessType,
	AuthenticationMethod,
	AuthenticationType,
	AuthorizationContext,
	MultiFactorAuthentication,
} from '../../types.js';
import { Token, AuthenticationBaseEntity } from '../entities/index.js';
import { AuthTokenProvider } from '../token/index.js';
import { checkAuthentication } from '../../helper-functions.js';
import { ChallengeError } from '../../errors.js';
import { BackendProvider, ResolverOptions, graphweaverMetadata } from '@exogee/graphweaver';
import { BaseAuthMethod } from './base-auth-method.js';
import { handleLogOnDidResolveOperation } from './utils.js';

export type WalletAddress = {
	address: string;
};

type Web3AuthProvider = BackendProvider<AuthenticationBaseEntity<WalletAddress>>;

const sensitiveFields = new Set(['token']);

// These match the defaults of the admin UI, which signs tokens with
// VITE_ADMIN_UI_AUTH_WEB3_TOKEN_DOMAIN and VITE_ADMIN_UI_AUTH_WEB3_TOKEN_EXPIRES_IN.
const web3TokenDomain = process.env.AUTH_WEB3_TOKEN_DOMAIN || 'graphweaver.com';
const web3TokenMaxAge = ms((process.env.AUTH_WEB3_TOKEN_MAX_AGE || '15m') as StringValue);

/**
 * Verifies a web3 token, which the wallet's owner signed with an expiry and domain of the signer's
 * choosing. It must be for this domain, so a token signed for another site can't be used here,
 * and live no longer than AUTH_WEB3_TOKEN_MAX_AGE, so a token that has been seen can't be used for
 * long.
 */
const verifyWeb3Token = (token: string) => {
	const { address, body } = Web3Token.verify(token, { domain: web3TokenDomain });

	const issuedAt = new Date(body['issued-at']).getTime();
	const expiresAt = new Date(body['expiration-time']).getTime();
	if (Number.isNaN(issuedAt) || Number.isNaN(expiresAt) || issuedAt > Date.now() + 60_000) {
		throw new Error('Web3 token has an invalid issue or expiry time.');
	}
	if (expiresAt - issuedAt > web3TokenMaxAge) {
		throw new Error('Web3 token lives longer than AUTH_WEB3_TOKEN_MAX_AGE allows.');
	}

	return { address };
};

export class Web3 extends BaseAuthMethod {
	private provider: Web3AuthProvider;
	private multiFactorAuthentication: () => Promise<MultiFactorAuthentication>;

	constructor({
		provider,
		multiFactorAuthentication,
	}: {
		provider: Web3AuthProvider;
		multiFactorAuthentication: () => Promise<MultiFactorAuthentication>;
	}) {
		super();
		this.provider = provider;

		if (multiFactorAuthentication) {
			this.multiFactorAuthentication = multiFactorAuthentication;
		} else {
			// Set a default MFA rule
			this.multiFactorAuthentication = async () => ({
				Everyone: {
					// all users must provide a OTP mfa when saving a wallet address
					Write: [{ factorsRequired: 1, providers: [AuthenticationMethod.PASSWORD] }],
				},
			});
		}

		graphweaverMetadata.addQuery({
			name: 'canEnrolWallet',
			getType: () => Boolean,
			resolver: this.canEnrolWallet.bind(this),
		});

		graphweaverMetadata.addMutation({
			name: 'enrolWallet',
			getType: () => Boolean,
			args: {
				token: () => String,
			},
			resolver: this.enrolWallet.bind(this),
			logOnDidResolveOperation: handleLogOnDidResolveOperation(sensitiveFields),
		});

		graphweaverMetadata.addMutation({
			name: 'verifyWeb3Challenge',
			getType: () => Token,
			args: {
				token: () => String,
			},
			resolver: this.verifyWeb3Challenge.bind(this),
			logOnDidResolveOperation: handleLogOnDidResolveOperation(sensitiveFields),
		});
	}

	/**
	 * Retrieve the user profile that matches the logged in user and wallet address
	 * @param userId of the current logged in user
	 * @param address web3 address used to sign the mfa message
	 * @returns return a UserProfile compatible entity
	 */
	async getWalletAddress(
		userId: string,
		address: string
	): Promise<AuthenticationBaseEntity<WalletAddress>> {
		const device = await this.provider.findOne({
			type: AuthenticationType.Web3WalletAddress,
			userId,
			data: {
				address,
			},
		});

		if (!device) throw new Error('Bad Request: Unknown user wallet address provided.');

		return device;
	}

	/**
	 * Save the wallet address and associate with this user
	 * @param userId of the current logged in user
	 * @param address web3 address used to sign the mfa message
	 * @returns return a boolean if successful
	 */
	async saveWalletAddress(userId: string, address: string): Promise<boolean> {
		// Let's check if we already have this combination in the database
		const existingDevice = await this.provider.findOne({
			type: AuthenticationType.Web3WalletAddress,
			userId,
			data: {
				address,
			},
		});

		// It is found so no need to add it again
		if (existingDevice) return true;

		// Insert the new wallet address into the database
		await this.provider.createOne({
			type: AuthenticationType.Web3WalletAddress,
			userId,
			data: {
				address,
			},
		});

		return true;
	}

	// Use this query to check if you can enrol a wallet
	async canEnrolWallet({
		context,
	}: ResolverOptions<unknown, AuthorizationContext>): Promise<boolean> {
		try {
			if (!context.token) throw new AuthenticationError('Challenge unsuccessful: Token missing.');
			if (!context.user?.id)
				throw new AuthenticationError('Challenge unsuccessful: User not found.');

			const mfa = await this.multiFactorAuthentication();
			if (mfa) await checkAuthentication(mfa, AccessType.Create, context.token);

			return true;
		} catch (e) {
			if (e instanceof AuthenticationError) throw e;
			if (e instanceof ChallengeError) throw e;
			if (e instanceof ForbiddenError) throw e;

			safeErrorLog(logger, e, 'Authentication failed with error');
			throw new AuthenticationError('Web3 authentication failed.');
		}
	}

	async enrolWallet({
		args: { token },
		context,
	}: ResolverOptions<{ token: string }, AuthorizationContext>): Promise<boolean> {
		try {
			if (!context.token) throw new AuthenticationError('Challenge unsuccessful: Token missing.');
			if (!context.user?.id)
				throw new AuthenticationError('Challenge unsuccessful: User not found.');
			if (!token) throw new AuthenticationError('Challenge unsuccessful: No web3 token.');

			const mfa = await this.multiFactorAuthentication();
			if (mfa) await checkAuthentication(mfa, AccessType.Create, context.token);

			const { address } = verifyWeb3Token(token);

			return this.saveWalletAddress(context.user.id, address);
		} catch (e) {
			if (e instanceof AuthenticationError) throw e;
			if (e instanceof ChallengeError) throw e;
			if (e instanceof ForbiddenError) throw e;

			safeErrorLog(logger, e, 'Authentication failed with error');
			throw new AuthenticationError('Web3 authentication failed.');
		}
	}

	async verifyWeb3Challenge({
		args: { token },
		context,
	}: ResolverOptions<{ token: string }, AuthorizationContext>): Promise<Token> {
		try {
			const userId = context.user?.id;
			if (!userId) throw new AuthenticationError('Challenge unsuccessful: Authentication failed.');
			if (!token) throw new AuthenticationError('Challenge unsuccessful: No web3 token.');
			if (!context.token) throw new AuthenticationError('Challenge unsuccessful: Token missing.');

			// Verify wallet address belongs to the logged in user
			const { address } = verifyWeb3Token(token);
			const walletAddress = await this.getWalletAddress(userId, address);

			// Double check the wallet address is for the current user
			if (userId !== walletAddress.userId) {
				throw new AuthenticationError('Challenge unsuccessful: Authentication failed.');
			}

			// Upgrade Token
			const tokenProvider = new AuthTokenProvider(AuthenticationMethod.WEB3);
			const existingAuthToken =
				typeof context.token === 'string'
					? await tokenProvider.decodeToken(context.token)
					: context.token;
			const authToken = await tokenProvider.stepUpToken(existingAuthToken);

			return authToken;
		} catch (e) {
			if (e instanceof AuthenticationError) throw e;

			safeErrorLog(logger, e, 'Authentication failed with error');
			throw new AuthenticationError('Web3 authentication failed.');
		}
	}
}
