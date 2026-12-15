import { generateKeyPairSync } from 'crypto';
import jwt from 'jsonwebtoken';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
	modulusLength: 2048,
	privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
	publicKeyEncoding: { type: 'spki', format: 'pem' },
});

// Serve the key from a stand-in for the provider's JWKS endpoint.
vi.mock('jwks-rsa', () => ({
	default: () => ({
		getSigningKey: (_kid: string, callback: (err: Error | null, key: unknown) => void) =>
			callback(null, { getPublicKey: () => publicKey }),
	}),
}));

const API = 'api://graphweaver';
const ISSUER = 'https://issuer.example/';

const tokenFor = (claims: Record<string, unknown>) =>
	`Bearer ${jwt.sign({ sub: 'user', ...claims }, privateKey, { algorithm: 'RS256', expiresIn: '5m' })}`;

// The provider reads its configuration when it is loaded, so load it after setting the environment.
const loadProvider = async (env: Record<string, string | undefined>) => {
	vi.resetModules();
	vi.stubEnv('AUTH_PUBLIC_KEY_PEM_BASE64', '');
	vi.stubEnv('AUTH_JWKS_URI', 'https://issuer.example/.well-known/jwks.json');
	vi.stubEnv('AUTH_JWT_ALGORITHM', 'RS256');
	for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value ?? '');
	const { AuthTokenProvider } = await import('./auth-token.js');
	return new AuthTokenProvider();
};

describe('AuthTokenProvider with a JWKS URI', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it('accepts a token for the configured audience and issuer', async () => {
		const provider = await loadProvider({ AUTH_JWT_AUDIENCE: API, AUTH_JWT_ISSUER: ISSUER });

		await expect(provider.decodeToken(tokenFor({ aud: API, iss: ISSUER }))).resolves.toMatchObject({
			sub: 'user',
		});
	});

	it('rejects a token issued for another audience', async () => {
		const provider = await loadProvider({ AUTH_JWT_AUDIENCE: API, AUTH_JWT_ISSUER: ISSUER });

		await expect(
			provider.decodeToken(tokenFor({ aud: 'api://something-else', iss: ISSUER }))
		).rejects.toThrow('jwt audience invalid');
	});

	it('rejects a token from another issuer', async () => {
		const provider = await loadProvider({ AUTH_JWT_AUDIENCE: API, AUTH_JWT_ISSUER: ISSUER });

		await expect(
			provider.decodeToken(tokenFor({ aud: API, iss: 'https://another-tenant.example/' }))
		).rejects.toThrow('jwt issuer invalid');
	});

	it('accepts any of several space separated audiences', async () => {
		const provider = await loadProvider({ AUTH_JWT_AUDIENCE: `api://other ${API}` });

		await expect(provider.decodeToken(tokenFor({ aud: API }))).resolves.toMatchObject({
			sub: 'user',
		});
	});

	it('does not check the audience or issuer when they are not configured', async () => {
		const provider = await loadProvider({});

		await expect(
			provider.decodeToken(tokenFor({ aud: 'api://anything', iss: 'https://anyone.example/' }))
		).resolves.toMatchObject({ sub: 'user' });
	});
});
