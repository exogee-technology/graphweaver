import {
	DatePickerInput,
	DateTimePicker,
	type CalendarAriaLabels,
	type DatePickerInputProps,
	type DateTimePickerProps,
	type DateStringValue,
} from '@mantine/dates';
import type { ReactNode } from 'react';

/** Dates are local ISO strings: `YYYY-MM-DD`, or `YYYY-MM-DD HH:mm:ss` when `withTime` is set. */
export type DateRangeValue = [DateStringValue | null, DateStringValue | null];

interface DatePickerBaseProps {
	label?: ReactNode;
	description?: ReactNode;
	error?: ReactNode;
	placeholder?: string;
	disabled?: boolean;
	clearable?: boolean;
	/** Also pick a time of day, to the second. */
	withTime?: boolean;
	/** dayjs format used to display the value. */
	valueFormat?: string;
	minDate?: DateStringValue;
	maxDate?: DateStringValue;
	'data-testid'?: string;
}

export interface SingleDatePickerProps extends DatePickerBaseProps {
	range?: false;
	value: DateStringValue | null;
	onChange: (value: DateStringValue | null) => void;
}

export interface RangeDatePickerProps extends DatePickerBaseProps {
	range: true;
	value: DateRangeValue;
	onChange: (value: DateRangeValue) => void;
}

export type DatePickerProps = SingleDatePickerProps | RangeDatePickerProps;

// Mantine leaves the calendar's navigation controls unlabelled.
const ariaLabels: CalendarAriaLabels = {
	monthLevelControl: 'Change month',
	yearLevelControl: 'Change year',
	nextMonth: 'Next month',
	previousMonth: 'Previous month',
	nextYear: 'Next year',
	previousYear: 'Previous year',
	nextDecade: 'Next decade',
	previousDecade: 'Previous decade',
};

const timeInputLabels = (prefix?: string) => {
	const label = (unit: string) =>
		prefix ? `${prefix} ${unit}` : unit[0].toUpperCase() + unit.slice(1);
	return {
		hoursInputLabel: label('hours'),
		minutesInputLabel: label('minutes'),
		secondsInputLabel: label('seconds'),
	};
};

export const DatePicker = ({
	range,
	withTime,
	value,
	onChange,
	'data-testid': testId,
	...shared
}: DatePickerProps) => {
	const common = {
		...shared,
		ariaLabels,
		popoverProps: { withinPortal: true },
		wrapperProps: { 'data-testid': testId },
	};

	// Mantine's components are generic over the picker type; narrow once here so callers get a simple API.
	if (withTime) {
		return range ? (
			<DateTimePicker
				{...(common as DateTimePickerProps<'range'>)}
				type="range"
				allowSingleDateInRange
				withSeconds
				timePickerProps={timeInputLabels('From')}
				endTimePickerProps={timeInputLabels('To')}
				value={value as DateRangeValue}
				onChange={onChange as (value: DateRangeValue) => void}
			/>
		) : (
			<DateTimePicker
				{...(common as DateTimePickerProps)}
				withSeconds
				timePickerProps={timeInputLabels()}
				value={value as DateStringValue | null}
				onChange={onChange as (value: DateStringValue | null) => void}
			/>
		);
	}

	return range ? (
		<DatePickerInput
			{...(common as DatePickerInputProps<'range'>)}
			type="range"
			allowSingleDateInRange
			value={value as DateRangeValue}
			onChange={onChange as (value: DateRangeValue) => void}
		/>
	) : (
		<DatePickerInput
			{...(common as DatePickerInputProps)}
			value={value as DateStringValue | null}
			onChange={onChange as (value: DateStringValue | null) => void}
		/>
	);
};
