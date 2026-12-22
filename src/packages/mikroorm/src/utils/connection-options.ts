import type { Options as MikroOrmOptions } from '@mikro-orm/core';
import { logger } from '@exogee/logger';

type Options = Partial<MikroOrmOptions>;

// MikroORM can read these from `clientUrl`, but any of them set explicitly wins over the URL.
const clientUrlFields = ['host', 'port', 'user', 'password', 'dbName'] as const;

const withoutUndefined = (options?: Options): Options => {
	if (!options) return {};
	return Object.fromEntries(
		Object.entries(options).filter(([, value]) => value !== undefined)
	) as Options;
};

const withoutClientUrlFields = (options: Options): Options => {
	const result = { ...options };
	for (const field of clientUrlFields) delete result[field];
	return result;
};

/**
 * MikroORM 6 handed `driverOptions` to knex, which took the database client's settings under
 * `connection`. MikroORM 7 hands them straight to the client, where that nesting either breaks the
 * connection or, worse, is ignored and connects without the TLS settings inside it.
 */
const rejectKnexDriverOptions = ({ driverOptions }: Options) => {
	// Kysely instances are also valid here and have a `connection` method, so only match objects.
	const connection = driverOptions?.connection;
	if (typeof connection !== 'object' || connection === null) return;

	// Name the settings but not their values, as they can include passwords and keys.
	const settings = Object.keys(connection).join(', ');
	throw new Error(
		`mikroOrmConfig.driverOptions.connection isn't supported since Graphweaver v3. Move its settings (${settings}) up into driverOptions itself, for example { driverOptions: { ssl } } instead of { driverOptions: { connection: { ssl } } }.`
	);
};

/**
 * Merges our defaults, the environment overrides and the user's MikroORM config, in that order of
 * precedence (lowest first).
 *
 * When the user's config has a `clientUrl`, the URL is the source of the connection details, so
 * the defaults and environment overrides must not supply them: MikroORM would let them win over
 * the URL and quietly connect somewhere else, such as our default `graphweaver` database.
 * Connection details the user sets next to `clientUrl` in their own config still win, which is
 * how MikroORM documents it.
 */
export const mergeConnectionOptions = ({
	defaults,
	environmentOverrides,
	mikroOrmConfig,
}: {
	defaults: Options;
	environmentOverrides?: Options;
	mikroOrmConfig?: Options;
}): Options => {
	const userConfig = withoutUndefined(mikroOrmConfig);
	rejectKnexDriverOptions(userConfig);

	let environment = withoutUndefined(environmentOverrides);
	let base = defaults;

	if (userConfig.clientUrl) {
		const ignored = clientUrlFields.filter((field) => field in environment);
		if (ignored.length) {
			logger.warn(
				{ ignored },
				'mikroOrmConfig.clientUrl is set, so these connection settings from the environment or the database secret are ignored. Remove clientUrl to use them instead.'
			);
		}

		base = withoutClientUrlFields(base);
		environment = withoutClientUrlFields(environment);
	}

	return { ...base, ...environment, ...userConfig };
};

/** Replaces the password in a connection URL so the URL can be logged. */
export const redactClientUrl = (clientUrl: string) => {
	try {
		const url = new URL(clientUrl);
		if (!url.password) return clientUrl;
		url.password = '***';
		return url.toString();
	} catch {
		// Not a URL we can parse, so we can't tell which part is the password.
		return '[unparseable clientUrl removed]';
	}
};

type EntityReference = NonNullable<Options['entities']>[number];

/** Classes have a name, folder paths and globs are already strings, and schemas carry a name. */
const nameOfEntity = (entity: EntityReference): string => {
	if (typeof entity === 'string') return entity;
	if (typeof entity === 'function') return entity.name;
	const { name } = entity;
	return typeof name === 'string' ? name : ((name as { name?: string })?.name ?? String(name));
};

/**
 * Returns connection params that are safe and readable to log.
 *
 * The password is removed and any password in `clientUrl` is redacted. Loggers serialise with
 * JSON, which turns a class in an array into `null` and drops a class-valued option entirely, so
 * entities are logged by name and options such as `driver` are logged as the class name.
 */
export const loggableConnectionParams = (params: Options): Record<string, unknown> => {
	const { password, ...rest } = params;
	const result: Record<string, unknown> = { ...rest };

	for (const [key, value] of Object.entries(result)) {
		if (typeof value === 'function') result[key] = value.name || '[anonymous function]';
	}

	if (rest.clientUrl) result.clientUrl = redactClientUrl(rest.clientUrl);
	if (rest.entities) result.entities = rest.entities.map(nameOfEntity);
	if (rest.entitiesTs) result.entitiesTs = rest.entitiesTs.map(nameOfEntity);

	return result;
};
