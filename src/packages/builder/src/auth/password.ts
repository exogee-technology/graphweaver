// @ts-expect-error This file is the only one we need for the bundle
import hashWasmArgon2 from 'hash-wasm/dist/argon2.umd.min.js';
import { ConnectionManager } from '@exogee/graphweaver-mikroorm';
import type { Kysely } from 'kysely';
import generatePassword from 'omgopass';

import { DatabaseOptions } from './index.js';
import { argon2IdOptions, closeConnection, openConnection } from './utils.js';

// It's a UMD build, which Node loads as CommonJS, so the functions hang off the default export.
const { argon2id } = hashWasmArgon2 as Pick<typeof import('hash-wasm'), 'argon2id'>;

interface GenerateAdminPasswordOptions extends DatabaseOptions {
	tableName: string;
}

export const generateAdminPassword = async (options: GenerateAdminPasswordOptions) => {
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

	const pwd = generatePassword();
	const hash = await argon2id({
		password: pwd,
		...argon2IdOptions,
	});
	const pwdString = `****** Admin Password: ${pwd} ******`;

	await (database.em.getKysely() as Kysely<any>)
		.insertInto(options.tableName)
		.values({
			username: 'admin',
			password: hash,
		})
		.execute();
	await closeConnection();

	const paddingLineString = '*'.repeat(pwdString.length);
	console.log(`\n\n${paddingLineString}`);
	console.log(pwdString);
	console.log(`${paddingLineString}\n`);
};
