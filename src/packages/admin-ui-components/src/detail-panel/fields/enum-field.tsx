import { MultiSelect, Select } from '@mantine/core';
import { useField } from 'formik';

import { Enum } from '../../utils/index.js';

export const EnumField = ({
	name,
	typeEnum,
	multiple,
	autoFocus = false,
	disabled = false,
}: {
	name: string;
	typeEnum: Enum;
	multiple?: boolean;
	autoFocus?: boolean;
	disabled?: boolean;
}) => {
	const [{ value }, _, helpers] = useField<string | string[] | null | undefined>({
		name,
		multiple,
	});

	// Values come in, and go back out, as the enum keys.
	const data = typeEnum.values.map(({ name }) => name);

	if (multiple) {
		return (
			<MultiSelect
				data={data}
				value={Array.isArray(value) ? value : []}
				onChange={(selected) => void helpers.setValue(selected)}
				searchable
				autoFocus={autoFocus}
				disabled={disabled}
			/>
		);
	}

	return (
		<Select
			data={data}
			value={typeof value === 'string' ? value : null}
			onChange={(selected) => void helpers.setValue(selected)}
			searchable
			clearable
			autoFocus={autoFocus}
			disabled={disabled}
		/>
	);
};
