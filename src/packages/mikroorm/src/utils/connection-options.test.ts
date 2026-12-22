import { describe, expect, test } from 'vitest';

import { EntitySchema } from '@mikro-orm/core';
import { Kysely, NodeSqliteDialect } from '@mikro-orm/sql';

import {
	loggableConnectionParams,
	mergeConnectionOptions,
	redactClientUrl,
} from './connection-options.js';

const defaults = { host: 'localhost', port: 5432, dbName: 'graphweaver' };

describe('mergeConnectionOptions', () => {
	test('applies defaults, then environment overrides, then the user config', () => {
		expect(
			mergeConnectionOptions({
				defaults,
				environmentOverrides: { host: 'env-host', dbName: undefined },
				mikroOrmConfig: { dbName: 'mine' },
			})
		).toEqual({ host: 'env-host', port: 5432, dbName: 'mine' });
	});

	test('leaves the connection details to clientUrl when the user config has one', () => {
		const clientUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/my_database';

		expect(mergeConnectionOptions({ defaults, mikroOrmConfig: { clientUrl } })).toEqual({
			clientUrl,
		});
	});

	test('ignores connection details from the environment when clientUrl is set', () => {
		const clientUrl = 'postgresql://db.example.com/my_database';

		expect(
			mergeConnectionOptions({
				defaults,
				environmentOverrides: {
					host: 'env-host',
					dbName: 'env-database',
					driverOptions: { ssl: true },
				},
				mikroOrmConfig: { clientUrl },
			})
		).toEqual({ clientUrl, driverOptions: { ssl: true } });
	});

	test('keeps connection details the user sets next to clientUrl', () => {
		const clientUrl = 'postgresql://db.example.com/my_database';

		expect(
			mergeConnectionOptions({ defaults, mikroOrmConfig: { clientUrl, dbName: 'override' } })
		).toEqual({ clientUrl, dbName: 'override' });
	});

	test('rejects driverOptions nested under connection, without printing their values', () => {
		const mikroOrmConfig = { driverOptions: { connection: { ssl: { ca: 'certificate' } } } };

		expect(() => mergeConnectionOptions({ defaults, mikroOrmConfig })).toThrow(
			/driverOptions\.connection isn't supported.*\(ssl\)/
		);
		expect(() => mergeConnectionOptions({ defaults, mikroOrmConfig })).not.toThrow(/certificate/);
	});

	test('accepts driverOptions in the current format', () => {
		const driverOptions = { ssl: { ca: 'certificate' } };

		expect(mergeConnectionOptions({ defaults, mikroOrmConfig: { driverOptions } })).toEqual({
			...defaults,
			driverOptions,
		});
	});

	test('accepts a Kysely instance, which has a connection method', () => {
		const driverOptions = new Kysely({ dialect: new NodeSqliteDialect(':memory:') });

		expect(
			mergeConnectionOptions({ defaults, mikroOrmConfig: { driverOptions } }).driverOptions
		).toBe(driverOptions);
	});

	test('does not change the objects it is given', () => {
		const environmentOverrides = { host: undefined, dbName: 'env-database' };
		mergeConnectionOptions({ defaults, environmentOverrides });

		expect(environmentOverrides).toEqual({ host: undefined, dbName: 'env-database' });
		expect(defaults).toEqual({ host: 'localhost', port: 5432, dbName: 'graphweaver' });
	});
});

describe('redactClientUrl', () => {
	test('replaces the password', () => {
		expect(redactClientUrl('postgresql://postgres:secret@127.0.0.1:5432/my_database')).toBe(
			'postgresql://postgres:***@127.0.0.1:5432/my_database'
		);
	});

	test('leaves a URL without a password alone', () => {
		expect(redactClientUrl('postgresql://postgres@127.0.0.1:5432/my_database')).toBe(
			'postgresql://postgres@127.0.0.1:5432/my_database'
		);
	});

	test('does not echo a value it cannot parse', () => {
		expect(redactClientUrl('not a url :secret@')).toBe('[unparseable clientUrl removed]');
	});
});

describe('loggableConnectionParams', () => {
	class Album {}
	class Artist {}
	class SqliteDriver {}

	test('logs entities by name, so they do not serialise as null', () => {
		const schema = new EntitySchema({ name: 'Track', properties: {} });
		const params = loggableConnectionParams({
			entities: [Album, Artist, schema, './dist/entities'],
			entitiesTs: [Album],
		});

		expect(params.entities).toEqual(['Album', 'Artist', 'Track', './dist/entities']);
		expect(params.entitiesTs).toEqual(['Album']);
		expect(JSON.parse(JSON.stringify(params)).entities).toEqual(params.entities);
	});

	test('logs class-valued options such as the driver by name', () => {
		expect(loggableConnectionParams({ driver: SqliteDriver as any }).driver).toBe('SqliteDriver');
	});

	test('removes the password and redacts it from clientUrl', () => {
		const params = loggableConnectionParams({
			password: 'secret',
			clientUrl: 'postgresql://postgres:secret@127.0.0.1:5432/my_database',
			dbName: 'my_database',
		});

		expect(params).toEqual({
			clientUrl: 'postgresql://postgres:***@127.0.0.1:5432/my_database',
			dbName: 'my_database',
		});
	});

	test('does not change the params it was given', () => {
		const original = { password: 'secret', entities: [Album] };
		loggableConnectionParams(original);
		expect(original).toEqual({ password: 'secret', entities: [Album] });
	});
});
