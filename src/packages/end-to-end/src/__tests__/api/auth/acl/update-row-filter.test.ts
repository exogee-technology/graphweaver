process.env.PASSWORD_AUTH_REDIRECT_URI = '*';

import { before, beforeEach, describe, test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'assert';
import Graphweaver from '@exogee/graphweaver-server';
import { BaseDataProvider, Entity, Field, Filter, ID } from '@exogee/graphweaver';
import {
	ApplyAccessControlList,
	CredentialStorage,
	hashPassword,
	Password,
	setAddUserToContext,
	UserProfile,
} from '@exogee/graphweaver-auth';

type Row = { id: string; ownerId: string; title: string };

let rows: Row[] = [];

/** Applies equality filters the way a database would. */
class MemoryProvider extends BaseDataProvider<Row> {
	private matches(row: Row, filter?: Filter<Row>): boolean {
		if (!filter) return true;
		return Object.entries(filter).every(([key, value]) => {
			if (key === '_and') return (value as Filter<Row>[]).every((f) => this.matches(row, f));
			if (key === '_or') return (value as Filter<Row>[]).some((f) => this.matches(row, f));
			return (row as any)[key] === value;
		});
	}

	async withTransaction<T>(callback: () => Promise<T>) {
		const snapshot = rows.map((row) => ({ ...row }));
		try {
			return await callback();
		} catch (error) {
			rows = snapshot;
			throw error;
		}
	}

	async find(filter?: Filter<Row>) {
		return rows.filter((row) => this.matches(row, filter));
	}

	async findOne(filter: Filter<Row>) {
		return (await this.find(filter))[0] ?? null;
	}

	async updateOne(id: string, item: Partial<Row>) {
		const row = rows.find((row) => row.id === id);
		if (!row) throw new Error(`No row ${id}`);
		Object.assign(row, item);
		return { ...row };
	}
}

@ApplyAccessControlList({
	Everyone: {
		all: (context) => ({ ownerId: context.user?.id }),
	},
})
@Entity('Note', { provider: new MemoryProvider('memory') })
export class Note {
	@Field(() => ID)
	id!: string;

	@Field(() => String)
	ownerId!: string;

	@Field(() => String)
	title!: string;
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

const updateNote = (data: Partial<Row>) =>
	graphweaver.executeOperation<{ updateNote: Row }>({
		http: { headers: new Headers({ authorization: token }) } as any,
		query: gql`
			mutation ($input: NoteUpdateInput!) {
				updateNote(input: $input) {
					id
					ownerId
					title
				}
			}
		`,
		variables: { input: data },
	});

describe('Row-level filters on update', () => {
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

	beforeEach(() => {
		rows = [
			{ id: '1', ownerId: 'alice', title: "Alice's note" },
			{ id: '2', ownerId: 'bob', title: "Bob's note" },
		];
	});

	test('a user can update their own row', async () => {
		const response = await updateNote({ id: '1', title: 'Changed' });

		assert(response.body.kind === 'single');
		assert.strictEqual(response.body.singleResult.errors, undefined);
		assert.strictEqual(rows[0].title, 'Changed');
	});

	test("a user cannot take over someone else's row by updating it into their filter", async () => {
		const response = await updateNote({ id: '2', ownerId: 'alice', title: 'Mine now' });

		assert(response.body.kind === 'single');
		assert.strictEqual(response.body.singleResult.errors?.[0]?.message, 'Forbidden');
		assert.deepStrictEqual(rows[1], { id: '2', ownerId: 'bob', title: "Bob's note" });
	});

	test('a user cannot move their own row out of their filter', async () => {
		const response = await updateNote({ id: '1', ownerId: 'bob' });

		assert(response.body.kind === 'single');
		assert.strictEqual(response.body.singleResult.errors?.[0]?.message, 'Forbidden');
		assert.strictEqual(rows[0].ownerId, 'alice');
	});
});
