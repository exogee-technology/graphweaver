import { DatePicker, type DateRangeValue } from '@exogee/graphweaver-ui';
import { useEffect, useRef, useState } from 'react';

import { AdminUIFilterType, dateTimeFieldTypes, Filter } from '../index.js';
import { fromPickerValue, toPickerValue } from './date-values.js';

export type DateRangeFilterType = { [x: string]: string } | undefined;

export interface DateRangeFilterProps {
	fieldName: string;
	entity: string; // Not used but added to conform to API
	onChange?: (fieldName: string, newFilter: Filter) => void;
	filter?: Filter;
	filterType: AdminUIFilterType.DATE_TIME_RANGE | AdminUIFilterType.DATE_RANGE;
	fieldType: string;
}

export const DateRangeFilter = ({
	fieldName,
	onChange,
	filter,
	filterType,
	fieldType,
}: DateRangeFilterProps) => {
	const startKey = `${fieldName}_gte`;
	const endKey = `${fieldName}_lte`;
	const withTime = filterType === AdminUIFilterType.DATE_TIME_RANGE;

	// A DATE_RANGE filter can sit on a field that stores a time. The user only picks days, and we
	// send timestamps covering the whole of those days.
	const sendsTimestamps = withTime || dateTimeFieldTypes.has(fieldType);

	const filterValue: DateRangeValue = [
		toPickerValue(filter?.[startKey], withTime),
		toPickerValue(filter?.[endKey], withTime),
	];

	// The picker reports a half-chosen range while the user picks the second day, and the filter we
	// send can differ from what's shown (a midnight end becomes the end of the day). So the picker
	// keeps its own value, which follows the filter only when something else changes it, e.g.
	// clearing all filters. Resyncing on our own changes would overwrite times as they're typed.
	const [value, setValue] = useState<DateRangeValue>(filterValue);
	const filterKey = filterValue.join('|');
	const sentFilterKey = useRef(filterKey);
	useEffect(() => {
		if (filterKey !== sentFilterKey.current) setValue(filterValue);
		sentFilterKey.current = filterKey;
	}, [filterKey]);

	const handleOnChange = (range: DateRangeValue) => {
		setValue(range);

		const [start, end] = range.map(fromPickerValue);
		if (!range[0] && !range[1]) {
			sentFilterKey.current = '|';
			return onChange?.(fieldName, {});
		}
		if (!start || !end) return;

		const from = withTime ? start : start.startOf('day');
		// Mantine gives a picked day a midnight time. A range ending at midnight would leave out the
		// whole of its last day, which is never what's meant, so it runs to the end of that day.
		const to = !withTime || end.equals(end.startOf('day')) ? end.endOf('day') : end;

		sentFilterKey.current = [toPickerValue(from, withTime), toPickerValue(to, withTime)].join('|');
		onChange?.(fieldName, {
			[startKey]: sendsTimestamps ? from.toISO() : from.toISODate(),
			[endKey]: sendsTimestamps ? to.toISO() : to.toISODate(),
		});
	};

	return (
		<DatePicker
			key={fieldName}
			range
			withTime={withTime}
			clearable
			placeholder={fieldName}
			value={value}
			onChange={handleOnChange}
			data-testid={`${fieldName}-filter`}
		/>
	);
};
