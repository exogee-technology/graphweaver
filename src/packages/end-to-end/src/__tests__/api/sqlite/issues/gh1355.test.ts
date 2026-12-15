// https://github.com/exogee-technology/graphweaver/issues/1355
// bigint primary keys come back from MikroORM as JS bigint values, which the GraphQL ID scalar
// must serialise as strings rather than throwing "ID cannot represent value".
import { after, before, beforeEach, describe, test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'assert';
import Graphweaver from '@exogee/graphweaver-server';
import { defineEntity, type InferEntity } from '@mikro-orm/core';
import { Field, ID, Entity, RelationshipField } from '@exogee/graphweaver';
import { ConnectionManager, MikroBackendProvider } from '@exogee/graphweaver-mikroorm';
import { SqliteDriver } from '@mikro-orm/sqlite';

// Both outside the 32-bit range of GraphQL's Int. They stay below Number.MAX_SAFE_INTEGER because the
// SQLite driver itself reads integers as JS numbers before MikroORM converts them to bigint.
const ARTIST_ID = BigInt('4000000000001');
const ALBUM_ID = BigInt('4000000000002');

const OrmArtist = defineEntity({
	name: 'Gh1355Artist',
	tableName: 'artist',
	properties: (p) => ({
		id: p.bigint().primary(),
		name: p.string(),
		albums: () => p.oneToMany(OrmAlbum).mappedBy('artist'),
	}),
});

const OrmAlbum = defineEntity({
	name: 'Gh1355Album',
	tableName: 'album',
	properties: (p) => ({
		id: p.bigint().primary(),
		title: p.string(),
		artist: () => p.manyToOne(OrmArtist).ref().nullable(),
	}),
});

type OrmArtist = InferEntity<typeof OrmArtist>;
type OrmAlbum = InferEntity<typeof OrmAlbum>;

const connection = {
	connectionManagerId: 'gh1355',
	mikroOrmConfig: {
		entities: [OrmArtist, OrmAlbum],
		driver: SqliteDriver,
		dbName: ':memory:',
	},
};

@Entity<Artist>('Artist', {
	provider: new MikroBackendProvider(OrmArtist.class as new () => OrmArtist, connection),
})
class Artist {
	@Field(() => ID, { primaryKeyField: true })
	id!: bigint;

	@Field(() => String)
	name!: string;

	@RelationshipField<Album>(() => [Album], { relatedField: 'artist' })
	albums!: Album[];
}

@Entity<Album>('Album', {
	provider: new MikroBackendProvider(OrmAlbum.class as new () => OrmAlbum, connection),
})
class Album {
	@Field(() => ID, { primaryKeyField: true })
	id!: bigint;

	@Field(() => String)
	title!: string;

	@RelationshipField<Album>(() => Artist, { id: (entity) => entity.artist?.id, nullable: true })
	artist?: Artist;
}

const graphweaver = new Graphweaver();

const execute = async <T>(query: ReturnType<typeof gql>, variables?: Record<string, unknown>) => {
	const response = await graphweaver.executeOperation<T>({ query, variables });
	assert(response.body.kind === 'single');
	expect(response.body.singleResult.errors).toBeUndefined();
	return response.body.singleResult.data as T;
};

before(async () => {
	const database = await ConnectionManager.connect('gh1355', connection);
	assert(database);
	await database.orm.schema.create();
});

after(async () => {
	await ConnectionManager.close('gh1355');
});

beforeEach(async () => {
	const database = ConnectionManager.database('gh1355');
	assert(database);
	await database.orm.schema.clear();

	const em = database.em.fork();
	const artist = em.create(OrmArtist, { id: ARTIST_ID, name: 'Nina Simone' });
	em.create(OrmAlbum, { id: ALBUM_ID, title: 'Pastel Blues', artist });
	await em.flush();
});

describe('#1355 - bigint primary keys', () => {
	test('serialises bigint IDs as strings without losing precision', async () => {
		const { artists } = await execute<{
			artists: { id: string; name: string; albums: { id: string; title: string }[] }[];
		}>(gql`
			query {
				artists {
					id
					name
					albums {
						id
						title
					}
				}
			}
		`);

		expect(artists).toEqual([
			{
				id: ARTIST_ID.toString(),
				name: 'Nina Simone',
				albums: [{ id: ALBUM_ID.toString(), title: 'Pastel Blues' }],
			},
		]);
	});

	test('resolves a bigint foreign key relationship', async () => {
		const { albums } = await execute<{
			albums: { id: string; artist: { id: string; name: string } }[];
		}>(gql`
			query {
				albums {
					id
					artist {
						id
						name
					}
				}
			}
		`);

		expect(albums).toEqual([
			{
				id: ALBUM_ID.toString(),
				artist: { id: ARTIST_ID.toString(), name: 'Nina Simone' },
			},
		]);
	});

	test('fetches a single entity by bigint ID', async () => {
		const { artist } = await execute<{ artist: { id: string; name: string } }>(
			gql`
				query ($id: ID!) {
					artist(id: $id) {
						id
						name
					}
				}
			`,
			{ id: ARTIST_ID.toString() }
		);

		expect(artist).toEqual({ id: ARTIST_ID.toString(), name: 'Nina Simone' });
	});
});
