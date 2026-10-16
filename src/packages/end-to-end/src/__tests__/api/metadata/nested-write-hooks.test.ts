import { beforeEach, describe, test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'assert';
import Graphweaver from '@exogee/graphweaver-server';
import { apollo } from '@exogee/graphweaver-server/apollo';
import {
	BaseDataProvider,
	CreateOrUpdateHookParams,
	Entity,
	Field,
	Hook,
	HookRegister,
	ID,
	RelationshipField,
} from '@exogee/graphweaver';

// ESLint, I know it looks like the entities in this file aren't used, but they actually are.
/* eslint-disable @typescript-eslint/no-unused-vars */

type Row = { id: string; [key: string]: unknown };

/** Keeps rows in memory, and records what it was asked to write. */
class MemoryProvider extends BaseDataProvider<Row> {
	rows = new Map<string, Row>();
	written: Partial<Row>[] = [];
	private nextId = 1;

	reset(rows: Row[] = []) {
		this.rows = new Map(rows.map((row) => [row.id, row]));
		this.written = [];
	}

	async findOne(filter: any) {
		return this.rows.get(String(filter.id)) ?? null;
	}

	async createOne(item: Partial<Row>) {
		this.written.push({ ...item });
		const row = { ...item, id: `${this.backendId}-${this.nextId++}` };
		this.rows.set(row.id, row);
		return row;
	}

	async createMany(items: Partial<Row>[]) {
		return Promise.all(items.map((item) => this.createOne(item)));
	}

	async updateOne(id: string, item: Partial<Row>) {
		this.written.push({ ...item });
		const row = { ...this.rows.get(id)!, ...item, id };
		this.rows.set(id, row);
		return row;
	}

	async updateMany(items: Partial<Row>[]) {
		return Promise.all(items.map((item) => this.updateOne(String(item.id), item)));
	}
}

const albumProvider = new MemoryProvider('album');
const trackProvider = new MemoryProvider('track');

const calls: { hook: string; items: Partial<Row>[]; entities?: unknown[] }[] = [];

/** Records a hook's call, and marks each item so the test can see the hook's output was written. */
const recordingHook =
	(hook: string, mark?: string) => async (params: CreateOrUpdateHookParams<any>) => {
		calls.push({
			hook,
			items: params.args.items.map((item) => ({ ...item })),
			entities: params.entities,
		});
		if (mark) for (const item of params.args.items) item.note = mark;
		return params;
	};

let refuseTracks = false;
const refusingHook = async (params: CreateOrUpdateHookParams<any>) => {
	if (refuseTracks) throw new Error('Tracks are refused.');
	return params;
};

@Hook(HookRegister.BEFORE_CREATE, recordingHook('Album BEFORE_CREATE', 'album hook ran'))
@Entity('Album', { provider: albumProvider })
class Album {
	@Field(() => ID)
	id!: string;

	@Field(() => String)
	name!: string;

	@Field(() => String, { nullable: true })
	note?: string;

	@RelationshipField<Track>(() => [Track], { relatedField: 'album' })
	tracks!: Track[];
}

@Hook(HookRegister.BEFORE_CREATE, recordingHook('Track BEFORE_CREATE', 'track hook ran'))
@Hook(HookRegister.BEFORE_CREATE, refusingHook)
@Hook(HookRegister.AFTER_CREATE, recordingHook('Track AFTER_CREATE'))
@Hook(HookRegister.BEFORE_UPDATE, recordingHook('Track BEFORE_UPDATE', 'track hook ran'))
@Hook(HookRegister.AFTER_UPDATE, recordingHook('Track AFTER_UPDATE'))
@Entity('Track', { provider: trackProvider })
class Track {
	@Field(() => ID)
	id!: string;

	@Field(() => String)
	name!: string;

	@Field(() => String, { nullable: true })
	note?: string;

	@RelationshipField<Track>(() => Album, {
		id: (entity) => (entity.album as any)?.id,
		nullable: true,
	})
	album?: Album;
}

const graphweaver = new Graphweaver({ engine: apollo() });

const execute = async (query: ReturnType<typeof gql>, variables?: Record<string, unknown>) => {
	const response = await graphweaver.executeOperation({ query, variables });
	assert(response.body.kind === 'single');
	return response.body.singleResult;
};

// The root entity's resolver runs its after hooks even with nothing to pass them, so leave those out.
const hooksCalled = () => calls.filter(({ items }) => items.length > 0).map(({ hook }) => hook);

describe('Hooks on nested writes', () => {
	beforeEach(() => {
		albumProvider.reset();
		trackProvider.reset();
		calls.length = 0;
		refuseTracks = false;
	});

	test("runs a nested entity's before and after create hooks, after its foreign key is set", async () => {
		const result = await execute(gql`
			mutation {
				createAlbum(input: { name: "Album", tracks: [{ name: "One" }, { name: "Two" }] }) {
					id
				}
			}
		`);
		expect(result.errors).toBeUndefined();

		expect(hooksCalled()).toEqual([
			'Album BEFORE_CREATE',
			'Track BEFORE_CREATE',
			'Track AFTER_CREATE',
		]);

		// Both tracks go to the hook together, already pointing at the album created before them.
		const [, before, after] = calls;
		expect(before.items).toEqual([
			{ name: 'One', album: { id: 'album-1' } },
			{ name: 'Two', album: { id: 'album-1' } },
		]);

		// What the hook returned is what's written.
		expect(trackProvider.written.map(({ note }) => note)).toEqual([
			'track hook ran',
			'track hook ran',
		]);

		// The after hook gets the items as written, and the entities that came back.
		expect(after.items.map(({ name }) => name)).toEqual(['One', 'Two']);
		expect(after.entities?.map((entity: any) => entity.id)).toEqual(['track-1', 'track-2']);
	});

	test("runs a nested entity's update hooks on a nested update", async () => {
		albumProvider.reset([{ id: 'album-1', name: 'Album' }]);
		trackProvider.reset([{ id: 'track-1', name: 'One', album: { id: 'album-1' } }]);

		const result = await execute(gql`
			mutation {
				updateAlbum(input: { id: "album-1", tracks: [{ id: "track-1", name: "Renamed" }] }) {
					id
				}
			}
		`);
		expect(result.errors).toBeUndefined();

		expect(hooksCalled()).toEqual(['Track BEFORE_UPDATE', 'Track AFTER_UPDATE']);
		expect(trackProvider.rows.get('track-1')).toMatchObject({
			name: 'Renamed',
			note: 'track hook ran',
		});
	});

	test('runs the hooks of an entity created through a many-to-one relationship', async () => {
		const result = await execute(gql`
			mutation {
				createTrack(input: { name: "One", album: { name: "Album" } }) {
					id
				}
			}
		`);
		expect(result.errors).toBeUndefined();

		// Track's own hooks are run by its resolver, around the nested album's.
		expect(hooksCalled()).toEqual([
			'Track BEFORE_CREATE',
			'Album BEFORE_CREATE',
			'Track AFTER_CREATE',
		]);
		expect(albumProvider.written).toEqual([{ name: 'Album', note: 'album hook ran' }]);
	});

	test("doesn't write a nested entity its before hook refuses", async () => {
		refuseTracks = true;

		const result = await execute(gql`
			mutation {
				createAlbum(input: { name: "Album", tracks: [{ name: "One" }] }) {
					id
				}
			}
		`);

		expect(result.errors?.[0]?.message).toBe('Tracks are refused.');
		expect(trackProvider.written).toEqual([]);
	});
});
