import crypto from 'crypto';
import {
	ConnectionManager,
	DatabaseType,
	ConnectionOptions,
	driverForDatabaseType,
} from '@exogee/graphweaver-mikroorm';

export const generateSalt = (): Uint8Array => {
	const salt = new Uint8Array(16);
	// Fill the salt array with cryptographically secure random numbers.
	return crypto.getRandomValues(salt);
};

export const argon2IdOptions = {
	// A getter, so that every hash made by spreading these options gets its own salt. A salt
	// generated once here would be shared by every hash the process makes.
	get salt() {
		return generateSalt();
	},
	parallelism: 4,
	iterations: 3,
	memorySize: 65536,
	hashLength: 32,
	outputType: 'encoded' as const,
};

export const openConnection = async (type: DatabaseType, options: ConnectionOptions) => {
	await ConnectionManager.connect('default', {
		mikroOrmConfig: {
			driver: await driverForDatabaseType(type),
			...options.mikroOrmConfig,
		},
	});
};

export const closeConnection = async () => {
	console.log('Closing database connection...');
	await ConnectionManager.close('default');
	console.log('Database connection closed.');
};
