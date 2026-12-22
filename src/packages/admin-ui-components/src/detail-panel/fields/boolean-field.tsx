import { Select } from '@mantine/core';
import { Field, FieldProps } from 'formik';

import { useDataTransform } from '../index.js';
import { EntityField } from '../../utils/index.js';

// The form keeps the selection as `[{ value }]`, matching the other select-based fields.
type BooleanFormValue = boolean | { value: boolean }[] | null | undefined;

const toSelectValue = (value: BooleanFormValue) => {
	const selected = Array.isArray(value) ? value[0]?.value : value;
	return typeof selected === 'boolean' ? String(selected) : null;
};

export const BooleanField = ({
	field,
	autoFocus,
	disabled = false,
}: {
	field: EntityField;
	autoFocus: boolean;
	disabled?: boolean;
}) => {
	useDataTransform({
		field,
		transform: async (value: unknown) => {
			if (!value || !Array.isArray(value)) return undefined;

			return value[0]?.value;
		},
	});

	return (
		<Field name={field.name}>
			{({ field, form }: FieldProps) => (
				<Select
					data={['true', 'false']}
					value={toSelectValue(field.value)}
					onChange={(selected) => {
						void form.setFieldValue(
							field.name,
							selected === null ? [] : [{ value: selected === 'true' }]
						);
					}}
					clearable
					disabled={disabled}
					autoFocus={autoFocus}
				/>
			)}
		</Field>
	);
};
