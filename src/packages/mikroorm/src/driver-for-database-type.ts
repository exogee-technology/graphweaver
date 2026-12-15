import type { Constructor, IDatabaseDriver } from '@mikro-orm/core';

import type { DatabaseType } from './database.js';

// The packages are optional peer dependencies, so they are only loaded for the database in use.
// SQLite uses the WebAssembly driver, as Graphweaver apps do, so nothing needs a native module.
const driverPackages: Record<DatabaseType, { packageName: string; exportName: string }> = {
	mssql: { packageName: '@mikro-orm/mssql', exportName: 'MsSqlDriver' },
	mysql: { packageName: '@mikro-orm/mysql', exportName: 'MySqlDriver' },
	postgresql: { packageName: '@mikro-orm/postgresql', exportName: 'PostgreSqlDriver' },
	sqlite: { packageName: 'mikro-orm-sqlite-wasm', exportName: 'SqliteDriver' },
};

// A dynamic import rather than createRequire(import.meta.url): Graphweaver apps bundle this package
// into CommonJS, where import.meta is empty, and import() works in both.
export const driverForDatabaseType = async (
	type: DatabaseType
): Promise<Constructor<IDatabaseDriver>> => {
	const { packageName, exportName } = driverPackages[type];
	const driverPackage = await import(packageName);
	return driverPackage[exportName];
};
