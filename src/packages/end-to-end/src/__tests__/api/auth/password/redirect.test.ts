import { describe, test } from 'node:test';
import gql from 'graphql-tag';
import Graphweaver, { MetadataHookParams } from '@exogee/graphweaver-server';
import { BaseDataProvider } from '@exogee/graphweaver';
import {
	UserProfile,
	AuthorizationContext,
	ForbiddenError,
	CredentialStorage,
	Password,
	setAddUserToContext,
} from '@exogee/graphweaver-auth';

const user = new UserProfile({
	id: '1',
	roles: ['admin'],
	displayName: 'Test User',
});

class PasswordBackendProvider extends BaseDataProvider<CredentialStorage> {}

export const password = new Password({
	provider: new PasswordBackendProvider('password'),
	getUserProfile: async (): Promise<UserProfile<unknown>> => user,
});

const beforeRead = async <C extends AuthorizationContext>(params: MetadataHookParams<C>) => {
	// Ensure only logged in users can access the admin ui metadata
	if (!params.context.token) throw new ForbiddenError('Forbidden');
	return params;
};

setAddUserToContext(async () => user);

const graphweaver = new Graphweaver({
	adminMetadata: {
		enabled: true,
		hooks: {
			beforeRead,
		},
	},
});

describe('Password Authentication - Redirect', () => {
	test('should redirect an unauthenticated user to the login screen.', async () => {
		const response = await graphweaver.executeOperation({
			query: gql`
				{
					_graphweaver {
						entities {
							name
						}
					}
				}
			`,
		});

		expect(response.http.headers.get('X-Auth-Redirect')).toBe(
			`${process.env.AUTH_BASE_URI}/auth/login?redirect_uri=${encodeURIComponent(
				process.env.AUTH_BASE_URI + '/'
			)}`
		);
	});

	// AUTH_WHITELIST_DOMAINS is "localhost" for these tests.
	const metadataQueryWithRedirect = (redirect: string) =>
		graphweaver.executeOperation({
			http: { headers: new Headers({ 'X-Auth-Request-Redirect': redirect }) } as any,
			query: gql`
				{
					_graphweaver {
						entities {
							name
						}
					}
				}
			`,
		});

	for (const redirect of [
		'http://localhost.attacker.example/',
		'http://attackerlocalhost/',
		'http://localhost-attacker.example/',
	]) {
		test(`should refuse to redirect to ${redirect}, which only contains a whitelisted domain`, async () => {
			await expect(metadataQueryWithRedirect(redirect)).rejects.toThrow('Unknown redirect URI');
		});
	}

	for (const redirect of ['http://localhost:9000/somewhere', 'http://admin.localhost:9000/']) {
		test(`should redirect to ${redirect}, which is a whitelisted domain or a subdomain of one`, async () => {
			const response = await metadataQueryWithRedirect(redirect);

			expect(response.http.headers.get('X-Auth-Redirect')).toContain(
				`redirect_uri=${encodeURIComponent(redirect)}`
			);
		});
	}
});
