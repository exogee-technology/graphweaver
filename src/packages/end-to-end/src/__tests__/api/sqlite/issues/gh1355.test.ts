// https://github.com/exogee-technology/graphweaver/issues/1355
// bigint primary keys come back from MikroORM as JS bigint values, which the GraphQL ID scalar
// must serialise as strings rather than throwing "ID cannot represent value".
import { after, before, describe, test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'assert';
import Graphweaver from '@exogee/graphweaver-server';
import { defineEntity, type InferEntity } from '@mikro-orm/core';
import { Field, ID, Entity, RelationshipField } from '@exogee/graphweaver';
import { ConnectionManager, MikroBackendProvider } from '@exogee/graphweaver-mikroorm';
import { SqliteDriver } from '@mikro-orm/sqlite';

// Both outside the 32-bit range of GraphQL's Int. They stay below Number.MAX_SAFE_INTEGER because the
// SQLite driver itself reads integers as JS numbers before MikroORM converts them to bigint.
const PARENT_ID = BigInt('4000000000001');
const CHILD_ID = BigInt('4000000000002');

// Mirrors the table from the issue, plus a self-reference so a bigint foreign key is covered too.
const OrmNote = defineEntity({
	name: 'Gh1355Note',
	tableName: 'test',
	properties: (p) => ({
		id: p.bigint().primary(),
		note: p.text(),
		parent: () => p.manyToOne(OrmNote).ref().nullable(),
	}),
});
type OrmNote = InferEntity<typeof OrmNote>;

const connectionManagerId = 'gh1355';
const connection = {
	connectionManagerId,
	mikroOrmConfig: { entities: [OrmNote], driver: SqliteDriver, dbName: ':memory:' },
};

@Entity<Note>('Note', {
	provider: new MikroBackendProvider(OrmNote.class as new () => OrmNote, connection),
})
export class Note {
	@Field(() => ID, { primaryKeyField: true })
	id!: bigint;

	@Field(() => String)
	note!: string;

	@RelationshipField<Note>(() => Note, { id: (entity) => entity.parent?.id, nullable: true })
	parent?: Note;
}

const graphweaver = new Graphweaver();

before(async () => {
	const database = await ConnectionManager.connect(connectionManagerId, connection);
	assert(database);
	await database.orm.schema.create();

	const em = database.em.fork();
	const parent = em.create(OrmNote, { id: PARENT_ID, note: 'parent' });
	em.create(OrmNote, { id: CHILD_ID, note: 'child', parent });
	await em.flush();
});

after(() => ConnectionManager.close(connectionManagerId));

describe('#1355 - bigint primary keys', () => {
	test('serialises bigint IDs, including bigint foreign keys, as strings', async () => {
		const response = await graphweaver.executeOperation<{
			notes: { id: string; note: string; parent: { id: string } | null }[];
		}>({
			query: gql`
				query {
					notes(pagination: { orderBy: { id: ASC } }) {
						id
						note
						parent {
							id
						}
					}
				}
			`,
		});

		assert(response.body.kind === 'single');
		expect(response.body.singleResult.errors).toBeUndefined();
		expect(response.body.singleResult.data?.notes).toEqual([
			{ id: PARENT_ID.toString(), note: 'parent', parent: null },
			{ id: CHILD_ID.toString(), note: 'child', parent: { id: PARENT_ID.toString() } },
		]);
	});

	test('fetches a single entity by bigint ID', async () => {
		const response = await graphweaver.executeOperation<{ note: { id: string; note: string } }>({
			query: gql`
				query ($id: ID!) {
					note(id: $id) {
						id
						note
					}
				}
			`,
			variables: { id: CHILD_ID.toString() },
		});

		assert(response.body.kind === 'single');
		expect(response.body.singleResult.errors).toBeUndefined();
		expect(response.body.singleResult.data?.note).toEqual({
			id: CHILD_ID.toString(),
			note: 'child',
		});
	});
});
