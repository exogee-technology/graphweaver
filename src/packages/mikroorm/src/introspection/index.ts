import { ConnectionOptions, DatabaseType } from '../database.js';
import { generate, APIOptions } from './generate.js';

export const introspection = async (
	databaseType: DatabaseType,
	options: ConnectionOptions,
	apiOptions?: APIOptions
) => generate(databaseType, options, apiOptions);
