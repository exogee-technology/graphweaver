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
