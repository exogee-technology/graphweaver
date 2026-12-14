// Data entities written with MikroORM's defineEntity() instead of decorators, served through
// MikroBackendProvider and Graphweaver's generated CRUD API.
import { after, before, beforeEach, describe, test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'assert';
import Graphweaver from '@exogee/graphweaver-server';
import { defineEntity, type InferEntity } from '@mikro-orm/core';
import { Field, ID, Entity, RelationshipField } from '@exogee/graphweaver';
import { ConnectionManager, MikroBackendProvider } from '@exogee/graphweaver-mikroorm';
import { SqliteDriver } from '@mikro-orm/sqlite';

const OrmArtist = defineEntity({
	name: 'DefineEntityArtist',
	tableName: 'artist',
	properties: (p) => ({
		id: p.integer().primary().autoincrement(),
		name: p.string(),
		albums: () => p.oneToMany(OrmAlbum).mappedBy('artist'),
	}),
});

const OrmAlbum = defineEntity({
	name: 'DefineEntityAlbum',
	tableName: 'album',
	properties: (p) => ({
		id: p.integer().primary().autoincrement(),
		title: p.string(),
		artist: () => p.manyToOne(OrmArtist).ref().nullable(),
	}),
});

type OrmArtist = InferEntity<typeof OrmArtist>;
type OrmAlbum = InferEntity<typeof OrmAlbum>;

const connection = {
	connectionManagerId: 'define-entity',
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
	id!: number;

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
	id!: number;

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
	const database = await ConnectionManager.connect('define-entity', connection);
	assert(database);
	await database.orm.schema.create();
});

after(async () => {
	await ConnectionManager.close('define-entity');
});

beforeEach(async () => {
	const database = ConnectionManager.database('define-entity');
	assert(database);
	await database.orm.schema.clear();
});

describe('Data entities defined with defineEntity()', () => {
	test('creates an artist with nested albums, then reads them both ways', async () => {
		const { createArtist } = await execute<{
			createArtist: { id: string; name: string; albums: { id: string; title: string }[] };
		}>(gql`
			mutation {
				createArtist(
					input: { name: "Nina Simone", albums: [{ title: "Pastel Blues" }, { title: "Silk & Soul" }] }
				) {
					id
					name
					albums {
						id
						title
					}
				}
			}
		`);

		expect(createArtist.name).toBe('Nina Simone');
		expect(createArtist.albums.map((album) => album.title).sort()).toEqual([
			'Pastel Blues',
			'Silk & Soul',
		]);

		const { albums } = await execute<{
			albums: { title: string; artist: { id: string; name: string } }[];
		}>(gql`
			query {
				albums(filter: { title_like: "%Blues%" }) {
					title
					artist {
						id
						name
					}
				}
			}
		`);

		expect(albums).toEqual([
			{ title: 'Pastel Blues', artist: { id: createArtist.id, name: 'Nina Simone' } },
		]);
	});

	test('moves an album to another artist by ID, counts and deletes', async () => {
		const { createArtists } = await execute<{ createArtists: { id: string }[] }>(gql`
			mutation {
				createArtists(input: [{ name: "First" }, { name: "Second" }]) {
					id
				}
			}
		`);
		const [first, second] = createArtists;

		const { createAlbum } = await execute<{ createAlbum: { id: string } }>(
			gql`
				mutation ($artistId: ID!) {
					createAlbum(input: { title: "Moving", artist: { id: $artistId } }) {
						id
					}
				}
			`,
			{ artistId: first.id }
		);

		// IDs arrive from GraphQL as strings while the columns are integers.
		const { updateAlbum } = await execute<{ updateAlbum: { artist: { name: string } } }>(
			gql`
				mutation ($id: ID!, $artistId: ID!) {
					updateAlbum(input: { id: $id, artist: { id: $artistId } }) {
						artist {
							name
						}
					}
				}
			`,
			{ id: createAlbum.id, artistId: second.id }
		);
		expect(updateAlbum.artist.name).toBe('Second');

		const { artists_aggregate } = await execute<{ artists_aggregate: { count: number } }>(gql`
			query {
				artists_aggregate {
					count
				}
			}
		`);
		expect(artists_aggregate.count).toBe(2);

		const { deleteAlbum } = await execute<{ deleteAlbum: boolean }>(
			gql`
				mutation ($id: ID!) {
					deleteAlbum(filter: { id: $id })
				}
			`,
			{ id: createAlbum.id }
		);
		expect(deleteAlbum).toBe(true);
	});
});
