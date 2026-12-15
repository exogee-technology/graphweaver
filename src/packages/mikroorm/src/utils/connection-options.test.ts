import { describe, expect, test } from 'vitest';

import { mergeConnectionOptions, redactClientUrl } from './connection-options.js';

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
