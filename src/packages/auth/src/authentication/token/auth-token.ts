import jwt, { Algorithm, JwtHeader, SigningKeyCallback } from 'jsonwebtoken';
import { logger, safeErrorLog } from '@exogee/logger';
import jwksClient from 'jwks-rsa';
import ms, { StringValue } from 'ms';

import { BaseAuthTokenProvider } from '../token/base-auth-token-provider.js';
import { AuthToken } from '../entities/token.js';
import { UserProfile } from '../../user-profile.js';
import { AuthenticationMethod, JwtPayload } from '../../types.js';

const expiresIn = process.env.AUTH_JWT_EXPIRES_IN ?? '8h';
const mfaExpiresIn = process.env.AUTH_JWT_CHALLENGE_EXPIRES_IN ?? '30m';
// Decode the two environment variables above from base64 and save as vars
const publicKey = process.env.AUTH_PUBLIC_KEY_PEM_BASE64
	? Buffer.from(process.env.AUTH_PUBLIC_KEY_PEM_BASE64, 'base64').toString('ascii')
	: undefined;

const privateKey = process.env.AUTH_PRIVATE_KEY_PEM_BASE64
	? Buffer.from(process.env.AUTH_PRIVATE_KEY_PEM_BASE64, 'base64').toString('ascii')
	: undefined;

const jwksUri = process.env.AUTH_JWKS_URI ? process.env.AUTH_JWKS_URI : undefined;

// Tokens from an external provider (AUTH_JWKS_URI) are signed with keys that provider shares across
// every application, and in some cases every tenant, it issues tokens for. Checking who a token was
// issued for and by keeps out tokens issued for anything else. Space separated, any may match.
const listFromEnvironment = (value?: string) => {
	const list = value?.split(/\s+/).filter((item) => item.length > 0) ?? [];
	return list.length > 0 ? (list as [string, ...string[]]) : undefined;
};
const audience = listFromEnvironment(process.env.AUTH_JWT_AUDIENCE);
const issuer = listFromEnvironment(process.env.AUTH_JWT_ISSUER);

if (jwksUri && !audience) {
	logger.warn(
		'AUTH_JWKS_URI is set without AUTH_JWT_AUDIENCE, so tokens the provider issued for any of its applications will be accepted. Set AUTH_JWT_AUDIENCE, and AUTH_JWT_ISSUER, to the values in the tokens issued for this API.'
	);
}

// There should be only one method to verify the token therefore we throw and error if both public key and JWKS URI are provided
if (publicKey && jwksUri) {
	throw new Error(`
    Authentication configuration error:

    Both a public key and a JWKS URI were detected. 
    Please use only one method for token verification to ensure security.

    If you intend to use an external JWKS URI, remove the 'PUBLIC_KEY' environment variable.
    If you intend to use a local public key, remove the 'JWKS_URI' environment variable.

    For more information, refer to our authentication configuration documentation: https://graphweaver.com/docs/authentication
  `);
}

/**
 * Removes any prefix from the given authorization header.
 * The prefix is assumed to be separated from the actual token by whitespace.
 * @param authorizationHeader The authorization header string.
 * @returns The modified authorization header with the prefix removed.
 */
const removeAuthPrefixIfPresent = (authorizationHeader: string): string => {
	const prefixPattern = /^\s*[\w-]+\s+/i;
	return authorizationHeader.replace(prefixPattern, '');
};

export const isExpired = (token: JwtPayload) => !token.exp || token.exp * 1000 < Date.now();

const TOKEN_PREFIX = 'Bearer';
const algorithm = (process.env.AUTH_JWT_ALGORITHM ?? 'ES256') as Algorithm;

export class AuthTokenProvider implements BaseAuthTokenProvider {
	constructor(private authMethod?: AuthenticationMethod) {}

	getSigningKey(header: JwtHeader, callback: SigningKeyCallback) {
		if (publicKey) return callback(null, publicKey);
		if (jwksUri) {
			const client = jwksClient({ jwksUri });
			client.getSigningKey(header?.kid, function (err, key) {
				const signingKey = key?.getPublicKey();
				callback(err, signingKey);
			});
		} else {
			callback(new Error('No public key or JWKS URI provided'));
		}
	}

	async generateToken(user: UserProfile<unknown>) {
		if (!privateKey) throw new Error('AUTH_PRIVATE_KEY_PEM_BASE64 is required in environment');
		const payload = { sub: user.id, amr: [AuthenticationMethod.PASSWORD] };

		try {
			const authToken = jwt.sign(payload, privateKey, {
				algorithm,
				expiresIn: expiresIn as StringValue,
			});
			const token = new AuthToken(`${TOKEN_PREFIX} ${authToken}`);
			return token;
		} catch (err) {
			safeErrorLog(logger, err);
			throw new Error('Could not generate token', { cause: err });
		}
	}

	async decodeToken(authToken: string): Promise<JwtPayload> {
		const token = removeAuthPrefixIfPresent(authToken);
		return new Promise((resolve, reject) => {
			jwt.verify(
				token,
				this.getSigningKey.bind(this),
				{
					algorithms: [algorithm],
					// Graphweaver's own tokens carry no audience or issuer, so these apply to external ones.
					...(jwksUri && audience ? { audience } : {}),
					...(jwksUri && issuer ? { issuer } : {}),
				},
				(err, payload) => {
					if (err) {
						safeErrorLog(logger, err);
						return reject(err instanceof Error ? err : new Error(String(err)));
					}

					if (typeof payload === 'string' || payload == undefined) {
						logger.error('JWT token payload is not an object');
						return reject(new Error('Verification of token failed'));
					}

					return resolve(payload);
				}
			);
		});
	}

	async stepUpToken(existingTokenPayload: JwtPayload) {
		if (!privateKey) throw new Error('AUTH_PRIVATE_KEY_PEM_BASE64 is required in environment');
		if (!this.authMethod) throw new Error('Please provide an authMethod in the constructor.');

		const expires = Math.floor((Date.now() + ms(mfaExpiresIn as StringValue)) / 1000);

		const amr = new Set([...(existingTokenPayload.amr ?? []), this.authMethod]);

		try {
			const token = jwt.sign(
				{
					...existingTokenPayload,
					amr: [...amr],
					acr: {
						values: {
							...(existingTokenPayload.acr?.values ?? {}),
							[this.authMethod]: expires, // ACR = Authentication Context Class Reference
						},
					},
				},
				privateKey,
				{
					algorithm,
				}
			);
			return new AuthToken(`${TOKEN_PREFIX} ${token}`);
		} catch (err) {
			safeErrorLog(logger, err);
			throw new Error('Token step-up failed', { cause: err });
		}
	}
}
