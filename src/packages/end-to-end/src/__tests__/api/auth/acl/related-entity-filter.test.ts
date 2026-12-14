process.env.PASSWORD_AUTH_REDIRECT_URI = '*';

import { before, describe, test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'assert';
import Graphweaver from '@exogee/graphweaver-server';
import {
	BaseDataProvider,
	Entity,
	Field,
	Filter,
	ID,
	RelationshipField,
} from '@exogee/graphweaver';
import {
	ApplyAccessControlList,
	CredentialStorage,
	hashPassword,
	Password,
	setAddUserToContext,
	UserProfile,
} from '@exogee/graphweaver-auth';

type UserRow = { id: string; name: string; secret: string };
type PostRow = { id: string; title: string; authorId: string };

const users: UserRow[] = [
	{ id: 'alice', name: 'Alice', secret: 'alice-secret' },
	{ id: 'bob', name: 'Bob', secret: 'bob-secret' },
];

const posts: PostRow[] = [
	{ id: '1', title: "Alice's post", authorId: 'alice' },
	{ id: '2', title: "Bob's post", authorId: 'bob' },
];

/** Applies equality, `_in`, `_and`, `_or` and `_not` filters the way a database would. */
const matches = (row: Record<string, unknown>, filter?: Filter<unknown>): boolean => {
	if (!filter) return true;
	return Object.entries(filter).every(([key, value]) => {
		if (key === '_and') return (value as Filter<unknown>[]).every((f) => matches(row, f));
		if (key === '_or') return (value as Filter<unknown>[]).some((f) => matches(row, f));
		if (key === '_not') return !matches(row, value as Filter<unknown>);
		// By the time a post filter reaches its provider, a filter on its author has become a list of
		// author IDs, because users live in another provider.
		if (key === 'author') return matches({ id: row.authorId }, value as Filter<unknown>);
		if (key.endsWith('_in')) return (value as unknown[]).includes(row[key.slice(0, -3)]);
		return row[key] === value;
	});
};

class MemoryProvider<D extends Record<string, unknown>> extends BaseDataProvider<D> {
	constructor(
		backendId: string,
		private rows: D[]
	) {
		super(backendId);
	}

	async find(filter?: Filter<D>) {
		return this.rows.filter((row) => matches(row, filter as Filter<unknown>));
	}

	async findOne(filter: Filter<D>) {
		return (await this.find(filter))[0] ?? null;
	}
}

@ApplyAccessControlList({
	Everyone: {
		read: (context) => ({ id: context.user?.id }),
	},
})
@Entity('User', { provider: new MemoryProvider('users', users) })
export class User {
	@Field(() => ID)
	id!: string;

	@Field(() => String)
	name!: string;

	@Field(() => String)
	secret!: string;
}

@ApplyAccessControlList({
	Everyone: {
		read: true,
	},
})
@Entity('Post', { provider: new MemoryProvider('posts', posts) })
export class Post {
	@Field(() => ID)
	id!: string;

	@Field(() => String)
	title!: string;

	@RelationshipField<PostRow>(() => User, { id: (post) => post.authorId })
	author!: User;
}

const alice = new UserProfile({ id: 'alice', roles: ['user'] });

class CredentialProvider extends BaseDataProvider<CredentialStorage> {
	async findOne() {
		return { id: 'alice', username: 'alice', password: await hashPassword('secret') };
	}
}

export const password = new Password({
	provider: new CredentialProvider('credentials'),
	getUserProfile: async () => alice,
});

setAddUserToContext(async () => alice);

const graphweaver = new Graphweaver();

let token = '';

const postIds = async (filter: Record<string, unknown>) => {
	const response = await graphweaver.executeOperation<{ posts: { id: string }[] }>({
		http: { headers: new Headers({ authorization: token }) } as any,
		query: gql`
			query ($filter: PostsListFilter) {
				posts(filter: $filter) {
					id
				}
			}
		`,
		variables: { filter },
	});

	assert(response.body.kind === 'single');
	assert.strictEqual(response.body.singleResult.errors, undefined);
	return response.body.singleResult.data?.posts.map((post) => post.id).sort();
};

describe('Filters on a related entity', () => {
	before(async () => {
		const response = await graphweaver.executeOperation<{
			loginPassword: { authToken: string };
		}>({
			query: gql`
				mutation {
					loginPassword(username: "alice", password: "secret") {
						authToken
					}
				}
			`,
		});
		assert(response.body.kind === 'single');
		token = response.body.singleResult.data?.loginPassword.authToken ?? '';
		assert(token.startsWith('Bearer '));
	});

	test('match related rows the user can read', async () => {
		assert.deepStrictEqual(await postIds({ author: { secret: 'alice-secret' } }), ['1']);
	});

	test("don't match related rows the user can't read", async () => {
		assert.deepStrictEqual(await postIds({ author: { secret: 'bob-secret' } }), []);
	});

	test("don't match related rows the user can't read inside _or", async () => {
		assert.deepStrictEqual(
			await postIds({ _or: [{ title: 'nothing' }, { author: { secret: 'bob-secret' } }] }),
			[]
		);
	});

	test('still return rows whose related row is hidden when the filter is negated', async () => {
		// The negated filter can't tell Bob's secret apart from any other value, so this reveals
		// nothing about Bob, and it still matches Bob's post, which the user is allowed to see.
		assert.deepStrictEqual(await postIds({ _not: { author: { secret: 'bob-secret' } } }), [
			'1',
			'2',
		]);
	});
});
