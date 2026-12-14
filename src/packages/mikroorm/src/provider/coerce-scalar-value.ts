import type { EntityProperty } from '@mikro-orm/core';

// GraphQL hands us IDs as strings, and some scalars arrive in a looser form than the entity declares
// (a numeric string for a number column, a timestamp for a Date). MikroORM 6 quietly converted
// these when it validated an entity before flushing. MikroORM 7 removed that conversion and rejects
// the flush instead, so we make the same conversions when we assign the values. Each one only
// applies when the result is exact; anything else is left alone for MikroORM to reject.

const toNumber = (value: unknown) => {
	if (typeof value !== 'string') return value;
	const number = Number(value);
	// Only convert when the string is exactly that number, so '1e3' or ' 2' stay as they are.
	return `${number}` === value ? number : value;
};

const timestampPattern = /^-?\d+(\.\d+)?$/;

const toDate = (value: unknown) => {
	if (typeof value !== 'string' && typeof value !== 'number') return value;
	const isTimestamp = typeof value === 'number' || timestampPattern.test(value);
	const date = new Date(isTimestamp ? Number(value) : value);
	return Number.isNaN(date.getTime()) ? value : date;
};

const toBoolean = (value: unknown) => (value === 0 || value === 1 ? value === 1 : value);

const convertersByRuntimeType = new Map<string, (value: unknown) => unknown>([
	['number', toNumber],
	['Date', toDate],
	['boolean', toBoolean],
]);

export const coerceScalarValue = (
	property: Pick<EntityProperty, 'runtimeType'>,
	value: unknown
) => {
	if (value === null || value === undefined) return value;
	const convert = convertersByRuntimeType.get(property.runtimeType);
	return convert ? convert(value) : value;
};
