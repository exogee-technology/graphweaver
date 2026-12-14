// Calls MikroBackendProvider directly with a nested object (not just an ID) for a many-to-one,
// which is the branch of assign() that sets the relation to the created or updated entity.
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'assert';
import { Ref } from '@mikro-orm/core';
import {
	Entity as DataEntity,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { Field, ID, Entity, RelationshipField } from '@exogee/graphweaver';
import { ConnectionManager, MikroBackendProvider } from '@exogee/graphweaver-mikroorm';
import { SqliteDriver } from '@mikro-orm/sqlite';

@DataEntity({ tableName: 'artist' })
class OrmArtist {
	@PrimaryKey({ type: 'integer', autoincrement: true })
	id!: number;

	@Property({ type: 'string' })
	name!: string;
}

@DataEntity({ tableName: 'album' })
class OrmAlbum {
	@PrimaryKey({ type: 'integer', autoincrement: true })
	id!: number;

	@Property({ type: 'string' })
	title!: string;

	@ManyToOne({ entity: () => OrmArtist, ref: true, nullable: true })
	artist?: Ref<OrmArtist>;
}

const connection = {
	connectionManagerId: 'nested-many-to-one',
	mikroOrmConfig: {
		entities: [OrmArtist, OrmAlbum],
		driver: SqliteDriver,
		dbName: ':memory:',
	},
};

const albumProvider = new MikroBackendProvider(OrmAlbum, connection);

@Entity<Artist>('Artist', { provider: new MikroBackendProvider(OrmArtist, connection) })
class Artist {
	@Field(() => ID, { primaryKeyField: true })
	id!: number;

	@Field(() => String)
	name!: string;
}

@Entity<Album>('Album', { provider: albumProvider })
class Album {
	@Field(() => ID, { primaryKeyField: true })
	id!: number;

	@Field(() => String)
	title!: string;

	@RelationshipField<Album>(() => Artist, { id: (entity) => entity.artist?.id, nullable: true })
	artist?: Artist;
}

const database = () => {
	const db = ConnectionManager.database('nested-many-to-one');
	assert(db);
	return db;
};

// Reads straight from the tables, so we see what was actually saved.
const rows = async () => {
	const connection = database().em.getConnection();
	return {
		artists: await connection.execute('SELECT id, name FROM artist ORDER BY id'),
		albums: await connection.execute('SELECT id, title, artist_id FROM album ORDER BY id'),
	};
};

before(async () => {
	await ConnectionManager.connect('nested-many-to-one', connection);
	await database().orm.schema.create();
});

after(async () => {
	await ConnectionManager.close('nested-many-to-one');
});

beforeEach(async () => {
	await database().orm.schema.clear();
});

describe('assign() with a nested many-to-one object', () => {
	test('A: creating an album with a new nested artist links the album to it', async () => {
		await albumProvider.createOne({ title: 'A', artist: { name: 'New' } } as any);
		const { artists, albums } = await rows();
		expect(artists).toEqual([{ id: 1, name: 'New' }]);
		expect(albums).toEqual([{ id: 1, title: 'A', artist_id: 1 }]);
	});

	test("B: updating the current artist's fields through the album", async () => {
		await albumProvider.createOne({ title: 'B', artist: { name: 'Old name' } } as any);
		const [{ id: albumId, artist_id }] = (await rows()).albums;
		assert(artist_id, 'A must pass for B to set up its data');
		await albumProvider.updateOne(albumId, { artist: { id: artist_id, name: 'New name' } } as any);
		const { artists, albums } = await rows();
		expect(artists).toEqual([{ id: artist_id, name: 'New name' }]);
		expect(albums).toEqual([{ id: albumId, title: 'B', artist_id }]);
	});

	test('C: updating the album with a new nested artist replaces the current one', async () => {
		await albumProvider.createOne({ title: 'C', artist: { name: 'First' } } as any);
		const [{ id: albumId, artist_id: firstArtistId }] = (await rows()).albums;
		assert(firstArtistId, 'A must pass for C to set up its data');
		await albumProvider.updateOne(albumId, { artist: { name: 'Second' } } as any);
		const { artists, albums } = await rows();
		expect(artists.map((artist: any) => artist.name)).toEqual(['First', 'Second']);
		const secondArtistId = artists[1].id;
		expect(albums).toEqual([{ id: albumId, title: 'C', artist_id: secondArtistId }]);
	});
});
