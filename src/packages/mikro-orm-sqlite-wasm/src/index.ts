import type { Configuration } from '@mikro-orm/core';
import {
	AbstractSqlDriver,
	BaseSqliteConnection,
	SqlitePlatform,
	type Dictionary,
} from '@mikro-orm/sql';
import { SqliteDialect, type Dialect, type SqliteDatabase } from 'kysely';
import sqlite3 from 'node-sqlite3-wasm';

// The same heuristic MikroORM uses for node:sqlite. Kysely asks whether a statement returns rows
// so it knows whether to call all() or run(); run() is what reports affected rows and insert IDs.
const returnsRows = (sql: string) =>
	/^\s*(select|pragma|explain|with)/i.test(sql) || /\breturning\b/i.test(sql);

// node-sqlite3-wasm keeps prepared statements in WebAssembly memory until they are finalised.
// Kysely never finalises the statements it prepares, so each call runs through the one-shot
// Database methods (which finalise for us), and iterate() finalises when the iterator closes.
const toKyselyDatabase = (database: sqlite3.Database): SqliteDatabase => ({
	close: () => database.close(),
	prepare: (sql: string) => ({
		reader: returnsRows(sql),
		all: (parameters) => database.all(sql, parameters as sqlite3.BindValues),
		run: (parameters) => database.run(sql, parameters as sqlite3.BindValues),
		iterate: function* (parameters) {
			const statement = database.prepare(sql);
			try {
				yield* statement.iterate(parameters as sqlite3.BindValues);
			} finally {
				statement.finalize();
			}
		},
	}),
});

class SqliteWasmConnection extends BaseSqliteConnection {
	private database?: sqlite3.Database;

	createKyselyDialect(options: Dictionary): Dialect {
		const dbName = options.dbName ?? this.config.get('dbName');
		this.database = new sqlite3.Database(dbName);

		return new SqliteDialect({
			database: toKyselyDatabase(this.database),
			onCreateConnection: this.options.onCreateConnection ?? this.config.get('onCreateConnection'),
		});
	}

	async executeDump(dump: string) {
		await this.ensureConnection();
		this.database!.exec(dump);
	}
}

export class SqliteDriver extends AbstractSqlDriver<SqliteWasmConnection> {
	constructor(config: Configuration) {
		super(config, new SqlitePlatform(), SqliteWasmConnection, ['kysely', 'node-sqlite3-wasm']);
	}
}
