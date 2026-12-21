process.env.PASSWORD_AUTH_REDIRECT_URI = '*';

import { before, beforeEach, describe, test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'assert';
import Graphweaver from '@exogee/graphweaver-server';
import { BaseDataProvider } from '@exogee/graphweaver';
import { createAwsCognitoUserProvider } from '@exogee/graphweaver-aws';
import {
	ApplyAccessControlList,
	CredentialStorage,
	hashPassword,
	Password,
	setAddUserToContext,
	UserProfile,
} from '@exogee/graphweaver-auth';

// Bob is first so that a provider returning the whole pool would hand Bob to a request for anyone.
const pool = [
	{ Username: 'bob', Groups: ['admins'] },
	{ Username: 'carol', Groups: [] },
	{ Username: 'alice', Groups: ['users'] },
].map(({ Username, Groups }) => ({
	Username,
	Enabled: true,
	UserStatus: 'CONFIRMED',
	Attributes: [{ Name: 'email', Value: `${Username}@example.com` }],
	Groups,
}));

const { entity: CognitoUser, provider } = createAwsCognitoUserProvider({
	region: 'ap-southeast-2',
	userPoolId: 'test-pool',
});

ApplyAccessControlList({
	Everyone: { read: (context) => ({ id: context.user?.id }) },
	admin: { read: true },
})(CognitoUser);

const alice = new UserProfile({ id: 'alice', roles: ['user'] });
const admin = new UserProfile({ id: 'bob', roles: ['admin'] });
let currentUser = alice;

class CredentialProvider extends BaseDataProvider<CredentialStorage> {
	async findOne() {
		return { id: 'user', username: 'user', password: await hashPassword('pw') };
	}
}
export const password = new Password({
	provider: new CredentialProvider('credentials'),
	getUserProfile: async () => currentUser,
});
setAddUserToContext(async (userId) => (userId === admin.id ? admin : alice));

const graphweaver = new Graphweaver();

// The Cognito commands the provider sends, by name.
let sent: string[] = [];

const login = async (user: UserProfile<string>) => {
	currentUser = user;
	const response = await graphweaver.executeOperation<{ loginPassword: { authToken: string } }>({
		query: gql`
			mutation {
				loginPassword(username: "user", password: "pw") {
					authToken
				}
			}
		`,
	});
	assert(response.body.kind === 'single');
	const token = response.body.singleResult.data?.loginPassword?.authToken;
	assert(token, JSON.stringify(response.body.singleResult.errors));
	return token;
};

const query = async (token: string, source: string) => {
	const response = await graphweaver.executeOperation<any>({
		http: { headers: new Headers({ authorization: token }) } as any,
		query: gql(source),
	});
	assert(response.body.kind === 'single');
	assert.strictEqual(response.body.singleResult.errors, undefined);
	// GraphQL results have null prototypes, which deepStrictEqual would not match with plain objects.
	return JSON.parse(JSON.stringify(response.body.singleResult.data));
};

const ids = (users: { id: string }[]) => users.map(({ id }) => id);

describe('ACL - Cognito users', () => {
	let aliceToken: string;
	let adminToken: string;

	before(async () => {
		// Answer the provider's AWS SDK calls from the pool above.
		await (provider as any).initFn;
		(provider as any).context.client.send = async (command: any) => {
			// The aws package is bundled, and esbuild can suffix class names, e.g. AdminGetUserCommand2.
			const name = command.constructor.name.replace(/\d+$/, '');
			sent.push(name);

			if (name === 'AdminGetUserCommand') {
				const user = pool.find(({ Username }) => Username === command.input.Username);
				if (!user) {
					throw Object.assign(new Error('User does not exist.'), { name: 'UserNotFoundException' });
				}
				const { Attributes, Groups, ...rest } = user;
				return { ...rest, UserAttributes: Attributes };
			}
			if (name === 'ListGroupsCommand')
				return { Groups: [{ GroupName: 'admins' }, { GroupName: 'users' }] };
			if (name === 'ListUsersInGroupCommand') {
				return { Users: pool.filter(({ Groups }) => Groups.includes(command.input.GroupName)) };
			}
			if (name === 'ListUsersCommand') return { Users: pool };
			throw new Error(`Unexpected Cognito command ${name}`);
		};

		aliceToken = await login(alice);
		adminToken = await login(admin);
	});

	beforeEach(() => {
		sent = [];
	});

	test('a user can read their own Cognito user, fetching only that user', async () => {
		const data = await query(
			aliceToken,
			`{ cognitoUsers { id username enabled email userStatus groups attributes } }`
		);

		assert.deepStrictEqual(data.cognitoUsers, [
			{
				id: 'alice',
				username: 'alice',
				enabled: true,
				email: 'alice@example.com',
				userStatus: 'CONFIRMED',
				// AdminGetUser does not return groups.
				groups: '',
				attributes: JSON.stringify([{ Name: 'email', Value: 'alice@example.com' }]),
			},
		]);
		assert.deepStrictEqual(sent, ['AdminGetUserCommand']);
	});

	test('a filter for another user returns nothing', async () => {
		const data = await query(aliceToken, `{ cognitoUsers(filter: { id: "bob" }) { id } }`);
		assert.deepStrictEqual(data.cognitoUsers, []);
	});

	test('filters that match other users return only the requesting user', async () => {
		for (const filter of [
			`{ id_in: ["alice", "bob", "carol"] }`,
			`{ email_ilike: "%@example.com" }`,
			`{ _or: [{ id: "alice" }, { id: "bob" }] }`,
			`{ _not: { id: "carol" } }`,
		]) {
			const data = await query(aliceToken, `{ cognitoUsers(filter: ${filter}) { id email } }`);
			assert.deepStrictEqual(
				data.cognitoUsers,
				[{ id: 'alice', email: 'alice@example.com' }],
				filter
			);
		}
	});

	test('a filter that matches only other users returns nothing', async () => {
		const data = await query(
			aliceToken,
			`{ cognitoUsers(filter: { _or: [{ id: "bob" }, { email: "carol@example.com" }] }) { id } }`
		);
		assert.deepStrictEqual(data.cognitoUsers, []);
	});

	test('reading another user by id returns null', async () => {
		const data = await query(aliceToken, `{ cognitoUser(id: "carol") { id email } }`);
		assert.strictEqual(data.cognitoUser, null);
	});

	test('reading a user that does not exist returns null', async () => {
		const data = await query(adminToken, `{ cognitoUser(id: "nobody") { id } }`);
		assert.strictEqual(data.cognitoUser, null);
	});

	test('a user who can read every user can filter the whole pool', async () => {
		const everyone = await query(adminToken, `{ cognitoUsers { id groups } }`);
		assert.deepStrictEqual(
			[...everyone.cognitoUsers].sort((a: any, b: any) => a.id.localeCompare(b.id)),
			[
				{ id: 'alice', groups: 'users' },
				{ id: 'bob', groups: 'admins' },
				{ id: 'carol', groups: '' },
			]
		);

		const filtered = await query(
			adminToken,
			`{ cognitoUsers(filter: { email_ilike: "C%", enabled: true }) { id } }`
		);
		assert.deepStrictEqual(ids(filtered.cognitoUsers), ['carol']);
	});
});
