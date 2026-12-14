process.env.PASSWORD_AUTH_REDIRECT_URI = '*';

import { beforeEach, describe, test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'assert';
import Graphweaver from '@exogee/graphweaver-server';
import { BaseDataProvider, Entity, Field, Filter, ID } from '@exogee/graphweaver';
import {
	ApplyAccessControlList,
	CredentialStorage,
	Password,
	UserProfile,
} from '@exogee/graphweaver-auth';

type Row = { id: string; ownerId: string };

const rows: Row[] = [
	{ id: '1', ownerId: 'alice' },
	{ id: '2', ownerId: 'bob' },
];

/** Applies equality filters the way a database would, and records what it was asked for. */
class MemoryProvider extends BaseDataProvider<Row> {
	filters: (Filter<Row> | undefined)[] = [];

	private matches(row: Row, filter?: Filter<Row>): boolean {
		if (!filter) return true;
		return Object.entries(filter).every(([key, value]) => {
			if (key === '_and') return (value as Filter<Row>[]).every((f) => this.matches(row, f));
			if (key === '_or') return (value as Filter<Row>[]).some((f) => this.matches(row, f));
			return (row as any)[key] === value;
		});
	}

	async find(filter?: Filter<Row>) {
		this.filters.push(filter);
		return rows.filter((row) => this.matches(row, filter));
	}

	async findOne(filter: Filter<Row>) {
		return (await this.find(filter))[0] ?? null;
	}
}

const provider = new MemoryProvider('memory');

@ApplyAccessControlList({
	Everyone: {
		// The usual "only your own rows" rule. A guest has no user id.
		read: (context) => ({ ownerId: context.user?.id }),
	},
})
@Entity('Note', { provider })
export class Note {
	@Field(() => ID)
	id!: string;

	@Field(() => String)
	ownerId!: string;
}

class CredentialProvider extends BaseDataProvider<CredentialStorage> {}

export const password = new Password({
	provider: new CredentialProvider('credentials'),
	getUserProfile: async () => new UserProfile({ id: 'alice', roles: [] }),
});

const graphweaver = new Graphweaver();

describe('Access control filters with undefined values', () => {
	beforeEach(() => {
		provider.filters = [];
	});

	test('a guest is forbidden when the row filter depends on a user id they do not have', async () => {
		const response = await graphweaver.executeOperation<{ notes: Row[] }>({
			query: gql`
				query {
					notes {
						id
						ownerId
					}
				}
			`,
		});

		assert(response.body.kind === 'single');
		assert.strictEqual(response.body.singleResult.data?.notes ?? null, null);
		assert.strictEqual(response.body.singleResult.errors?.[0]?.message, 'Forbidden');
		// The provider was never asked for rows without the owner filter.
		assert.deepStrictEqual(provider.filters, []);
	});
});
