// @ts-expect-error This file is the only one we need for the bundle
import hashWasmArgon2 from 'hash-wasm/dist/argon2.umd.min.js';
import { ConnectionManager } from '@exogee/graphweaver-mikroorm';
import type { Kysely } from 'kysely';
import crypto from 'crypto';

import { DatabaseOptions } from './index.js';
import { argon2IdOptions, closeConnection, openConnection } from './utils.js';

// It's a UMD build, which Node loads as CommonJS, so the functions hang off the default export.
const { argon2id } = hashWasmArgon2 as Pick<typeof import('hash-wasm'), 'argon2id'>;

interface GenerateApiKeyOptions extends DatabaseOptions {
	tableName: string;
}

const generateKeyAndSecret = async () => {
	// Generate secret

	const secretKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
		'encrypt',
	]);
	const { k: secretValue } = await crypto.subtle.exportKey('jwk', secretKey);

	const generatedKey = crypto.randomUUID();

	// An exported AES key always has `k`, but the JWK type has every member optional.
	if (!secretValue) throw new Error('Unable to export the generated API key secret.');

	return { key: generatedKey, secret: secretValue };
};

export const generateApiKey = async (options: GenerateApiKeyOptions) => {
	if (!options.source) {
		throw new Error('No source specified, please specify a data source.');
	}

	await openConnection(options.source, {
		mikroOrmConfig: {
			host: options.host,
			port: options.port,
			user: options.user,
			password: options.password,
			dbName: options.dbName,
		},
	});

	const database = ConnectionManager.database('default');
	if (!database)
		throw new Error(
			`Warning: Unable to connect to database. Please check the connection settings and try again`
		);

	const { key, secret } = await generateKeyAndSecret();
	const hash = await argon2id({
		password: secret,
		...argon2IdOptions,
	});
	const base64ApiKey = Buffer.from(`${key}:${secret}`).toString('base64');
	const keyString = `**** API Key: ${base64ApiKey} ****`;

	await (database.em.getKysely() as Kysely<any>)
		.insertInto(options.tableName)
		.values({
			api_key: key,
			secret: hash,
			roles: 'ApiKeyUsers',
		})
		.execute();
	await closeConnection();

	const paddingLineString = '*'.repeat(keyString.length);
	console.log(`\n\n${paddingLineString}`);
	console.log(keyString);
	console.log(`${paddingLineString}\n`);
};
