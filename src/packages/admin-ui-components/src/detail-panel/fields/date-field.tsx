import { DatePicker } from '@exogee/graphweaver-ui';
import { Field, FieldProps } from 'formik';
import { DateTime } from 'luxon';

import { useDataTransform } from '../use-data-transform';
import { AdminUIFilterType, EntityField } from '../../utils';
import { dateTimeFieldTypes } from '../../filters';
import { fromPickerValue, toPickerValue } from '../../filters/date-values';

interface Props {
	field: EntityField;
	filterType: AdminUIFilterType.DATE_TIME_RANGE | AdminUIFilterType.DATE_RANGE;
	fieldType: string;
}

export const DateField = (props: Props) => {
	const { field, filterType, fieldType } = props;
	const withTime = filterType === AdminUIFilterType.DATE_TIME_RANGE;

	// Before we go up to the server we need to change over to a string from a Luxon date.
	useDataTransform({
		field,
		transform: async (value: unknown) => {
			if (!value || !DateTime.isDateTime(value)) return undefined;

			return withTime || dateTimeFieldTypes.has(fieldType) ? value.toISO() : value.toISODate();
		},
	});

	return (
		<Field name={field.name}>
			{({ field, form }: FieldProps) => (
				<DatePicker
					withTime={withTime}
					clearable
					value={toPickerValue(field.value, withTime)}
					onChange={(value) => void form.setFieldValue(field.name, fromPickerValue(value))}
				/>
			)}
		</Field>
	);
};
