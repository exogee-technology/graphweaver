// Cognito's admin API cannot filter by most of the fields Graphweaver exposes, so the provider
// filters users in memory. Access control filters reach the provider combined with the caller's
// filter (as `{ _and: [callerFilter, accessFilter] }`), so every part of a filter must be applied:
// anything this cannot evaluate throws rather than matching.

type Filter = Record<string, unknown>;

const has = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const likeToRegExp = (pattern: string, flags = '') =>
	new RegExp(`^${escapeRegExp(pattern).replaceAll('%', '.*').replaceAll('_', '.')}$`, `s${flags}`);

const equals = (fieldValue: unknown, filterValue: unknown) =>
	filterValue === null
		? fieldValue === null || fieldValue === undefined
		: fieldValue === filterValue;

const operators: Record<string, (fieldValue: unknown, filterValue: unknown) => boolean> = {
	ne: (fieldValue, filterValue) => !equals(fieldValue, filterValue),
	in: (fieldValue, filterValue) => asArray(filterValue).some((value) => equals(fieldValue, value)),
	nin: (fieldValue, filterValue) =>
		!asArray(filterValue).some((value) => equals(fieldValue, value)),
	null: (fieldValue, filterValue) =>
		(fieldValue === null || fieldValue === undefined) === asBoolean(filterValue),
	notnull: (fieldValue, filterValue) =>
		(fieldValue !== null && fieldValue !== undefined) === asBoolean(filterValue),
	like: (fieldValue, filterValue) =>
		typeof fieldValue === 'string' && likeToRegExp(asString(filterValue)).test(fieldValue),
	ilike: (fieldValue, filterValue) =>
		typeof fieldValue === 'string' && likeToRegExp(asString(filterValue), 'i').test(fieldValue),
};

function asArray(value: unknown): unknown[] {
	if (!Array.isArray(value)) throw new Error('Cognito filter: expected a list of values.');
	return value;
}

function asBoolean(value: unknown): boolean {
	if (typeof value !== 'boolean') throw new Error('Cognito filter: expected true or false.');
	return value;
}

function asString(value: unknown): string {
	if (typeof value !== 'string') throw new Error('Cognito filter: expected a string pattern.');
	return value;
}

const asFilters = (value: unknown, key: string): Filter[] => {
	if (!Array.isArray(value)) throw new Error(`Cognito filter: ${key} expects a list of filters.`);
	return value;
};

/**
 * Whether a record matches a Graphweaver filter. `fields` holds the record's GraphQL field values;
 * a filter on any other field throws.
 */
export const matchesFilter = (fields: Record<string, unknown>, filter?: Filter | null): boolean => {
	if (filter === undefined || filter === null) return true;
	if (typeof filter !== 'object') throw new Error('Cognito filter: expected an object.');

	for (const [key, value] of Object.entries(filter)) {
		// Graphweaver omits filter keys that were not given; undefined is never a condition.
		if (value === undefined) continue;

		if (key === '_and') {
			if (!asFilters(value, key).every((condition) => matchesFilter(fields, condition))) {
				return false;
			}
		} else if (key === '_or') {
			if (!asFilters(value, key).some((condition) => matchesFilter(fields, condition))) {
				return false;
			}
		} else if (key === '_not') {
			if (value === null || typeof value !== 'object') {
				throw new Error('Cognito filter: _not expects a filter.');
			}
			if (matchesFilter(fields, value as Filter)) return false;
		} else if (has(fields, key)) {
			if (!equals(fields[key], value)) return false;
		} else {
			// Field names here have no underscores, so the operator follows the last one.
			const separator = key.lastIndexOf('_');
			const field = key.slice(0, separator);
			const operator = key.slice(separator + 1);

			if (separator < 0 || !has(fields, field) || !has(operators, operator)) {
				throw new Error(`Cognito filter: '${key}' is not supported.`);
			}
			if (!operators[operator](fields[field], value)) return false;
		}
	}

	return true;
};

/**
 * The id a filter requires every matching record to have, if there is one: an `id` equality at the
 * top level or within an `_and`. Records with any other id cannot match.
 */
export const requiredId = (filter?: Filter | null): string | undefined => {
	if (!filter || typeof filter !== 'object') return undefined;
	if (typeof filter.id === 'string') return filter.id;
	if (Array.isArray(filter._and)) {
		for (const condition of filter._and) {
			const id = requiredId(condition);
			if (id !== undefined) return id;
		}
	}
	return undefined;
};
