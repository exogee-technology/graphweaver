import type { EntityProperty } from '@mikro-orm/core';

// GraphQL hands us IDs as strings, and some scalars arrive in a looser form than the entity declares
// (a numeric string for a number column, a timestamp for a Date). MikroORM 6 quietly converted
// these when it validated an entity before flushing. MikroORM 7 removed that conversion and rejects
// the flush instead, so we make the same conversions when we assign the values. Each one only
// applies when the result is exact; anything else is left alone for MikroORM to reject.
export const coerceScalarValue = (
	property: Pick<EntityProperty, 'runtimeType'>,
	value: unknown
) => {
	if (value === null || value === undefined) return value;

	switch (property.runtimeType) {
		case 'number':
			if (typeof value === 'string') {
				const number = +value;
				// Only convert when the string is exactly that number, so '1e3' or ' 2' stay as they are.
				return `${number}` === value ? number : value;
			}
			return value;

		case 'Date':
			if (typeof value === 'string' || typeof value === 'number') {
				const date =
					typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value)
						? new Date(+value)
						: new Date(value);
				return isNaN(date.getTime()) ? value : date;
			}
			return value;

		case 'boolean':
			if (value === 0 || value === 1) return value === 1;
			return value;

		default:
			return value;
	}
};
