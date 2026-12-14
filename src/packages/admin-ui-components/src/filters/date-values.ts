import { DateTime } from 'luxon';

/**
 * Date pickers work in local `yyyy-MM-dd` (or `yyyy-MM-dd HH:mm:ss`) strings, while filters and
 * forms hold Luxon dates or ISO strings. These convert between the two.
 */
export const toPickerValue = (value: unknown, withTime: boolean): string | null => {
	const date = DateTime.isDateTime(value)
		? value
		: typeof value === 'string'
			? DateTime.fromISO(value)
			: value instanceof Date
				? DateTime.fromJSDate(value)
				: undefined;

	if (!date?.isValid) return null;
	return date.toFormat(withTime ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd');
};

export const fromPickerValue = (value: string | null): DateTime | undefined => {
	if (!value) return undefined;
	const date = DateTime.fromSQL(value);
	return date.isValid ? date : undefined;
};
