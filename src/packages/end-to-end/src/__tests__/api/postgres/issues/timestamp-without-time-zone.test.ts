/**
 * Regression: 3.0.0-beta-1 turned MikroORM's forceUtcTimezone off for every driver, but MikroORM 6
 * had it on for Postgres. Anywhere that doesn't run in UTC, `timestamp without time zone` values
 * shifted by the UTC offset on their way in and out.
 *
 * Run: `DATABASE=postgres pnpm node-test src/__tests__/api/postgres/issues/timestamp-without-time-zone.test.ts`
 * (PostgreSQL must be reachable with standard e2e credentials and database `gw`.)
 */
// CI runs in UTC, where the shift is zero. Each test file has its own process, so this stays here.
process.env.TZ = 'Australia/Melbourne';

import { after, before, beforeEach, describe, test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'node:assert';
import Graphweaver from '@exogee/graphweaver-server';
import { Entity as DataEntity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { Entity, Field, ID } from '@exogee/graphweaver';
import { ConnectionManager, MikroBackendProvider } from '@exogee/graphweaver-mikroorm';
import { ISODateStringScalar } from '@exogee/graphweaver-scalars';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';

const TABLE = 'gw_timestamp_without_time_zone';
const CM_ID = 'timestamp-without-time-zone-test';

@DataEntity({ tableName: TABLE })
class OrmTimestampEvent {
	@PrimaryKey({ type: 'number' })
	id!: number;

	@Property({ type: 'Date', columnType: 'timestamp' })
	happenedAt!: Date;
}

const connection = {
	connectionManagerId: CM_ID,
	mikroOrmConfig: {
		entities: [OrmTimestampEvent],
		driver: PostgreSqlDriver,
		host: process.env.DATABASE_HOST || 'localhost',
		port: process.env.DATABASE_PORT ? Number.parseInt(process.env.DATABASE_PORT, 10) : 5432,
		user: process.env.DATABASE_USERNAME || 'postgres',
		password: process.env.DATABASE_PASSWORD || 'postgres',
		dbName: process.env.DATABASE_NAME || 'gw',
	},
};

@Entity('TimestampEvent', {
	provider: new MikroBackendProvider(OrmTimestampEvent, connection),
	apiOptions: { clientGeneratedPrimaryKeys: true },
})
export class TimestampEvent {
	@Field(() => ID)
	id!: number;

	@Field(() => ISODateStringScalar)
	happenedAt!: Date;
}

const graphweaver = new Graphweaver();

const shouldRun = process.env.DATABASE === 'postgres';

(shouldRun ? describe : describe.skip)('Postgres timestamp without time zone', () => {
	const execute = async (sql: string) => {
		const database = await ConnectionManager.connect(CM_ID, connection);
		assert(database !== undefined);
		return database.em.getConnection().execute(sql);
	};

	before(async () => {
		assert.notEqual(new Date('2026-01-01T00:00:00Z').getTimezoneOffset(), 0);

		await execute(`DROP TABLE IF EXISTS ${TABLE}`);
		await execute(`
			CREATE TABLE ${TABLE} (
				id integer PRIMARY KEY,
				happened_at timestamp without time zone NOT NULL
			)
		`);
	});

	after(async () => {
		await execute(`DROP TABLE IF EXISTS ${TABLE}`);
		await ConnectionManager.close(CM_ID);
	});

	beforeEach(async () => {
		await execute(`DELETE FROM ${TABLE}`);
	});

	test('reads the stored value as UTC', async () => {
		await execute(`INSERT INTO ${TABLE} (id, happened_at) VALUES (1, '2026-01-01 00:00:00')`);

		const response = await graphweaver.executeOperation({
			query: gql`
				query {
					timestampEvent(id: "1") {
						happenedAt
					}
				}
			`,
		});

		assert(response.body.kind === 'single');
		expect(response.body.singleResult.errors).toBeUndefined();
		expect(response.body.singleResult.data).toEqual({
			timestampEvent: { happenedAt: '2026-01-01T00:00:00.000Z' },
		});
	});

	test('writes the value as UTC', async () => {
		const response = await graphweaver.executeOperation({
			query: gql`
				mutation {
					createTimestampEvent(input: { id: "1", happenedAt: "2026-01-01T00:00:00.000Z" }) {
						happenedAt
					}
				}
			`,
		});

		assert(response.body.kind === 'single');
		expect(response.body.singleResult.errors).toBeUndefined();
		expect(response.body.singleResult.data).toEqual({
			createTimestampEvent: { happenedAt: '2026-01-01T00:00:00.000Z' },
		});
		expect(await execute(`SELECT happened_at::text AS happened_at FROM ${TABLE}`)).toEqual([
			{ happened_at: '2026-01-01 00:00:00' },
		]);
	});

	test('can be turned off in mikroOrmConfig', async () => {
		await execute(`INSERT INTO ${TABLE} (id, happened_at) VALUES (1, '2026-01-01 00:00:00')`);

		const localTimeId = `${CM_ID}-local-time`;
		const database = await ConnectionManager.connect(localTimeId, {
			connectionManagerId: localTimeId,
			mikroOrmConfig: { ...connection.mikroOrmConfig, forceUtcTimezone: false },
		});
		assert(database !== undefined);

		try {
			const event = await database.em.fork().findOneOrFail(OrmTimestampEvent, { id: 1 });
			// Midnight in Melbourne, which is 11 hours ahead of UTC in January.
			expect(event.happenedAt.toISOString()).toBe('2025-12-31T13:00:00.000Z');
		} finally {
			await ConnectionManager.close(localTimeId);
		}
	});
});
