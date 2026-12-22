import { TextInput } from '@mantine/core';

import { Filter } from '../index.js';

export interface TextFilterProps {
	fieldName: string;
	entity: string;
	onChange?: (fieldName: string, newFilter: Filter) => void;
	caseInsensitive?: boolean;
	substringMatch?: boolean;
	filter?: Filter;
}

export const TextFilter = ({
	fieldName,
	onChange,
	filter,
	caseInsensitive,
	substringMatch,
}: TextFilterProps) => {
	let filterKey = fieldName;
	if (substringMatch) filterKey = `${fieldName}_like`;
	if (caseInsensitive) filterKey = `${fieldName}_ilike`;

	let value = String(filter?.[filterKey] ?? '');
	if (caseInsensitive || substringMatch) value = value.replaceAll('\\%', '%');
	if (substringMatch) value = value.slice(1, -1);

	return (
		<TextInput
			key={fieldName}
			placeholder={fieldName}
			value={value}
			onChange={(event) => {
				let newValue = event.currentTarget.value;
				// In either case we'll use ilike so we should escape any literal % characters
				if (caseInsensitive || substringMatch) newValue = newValue.replaceAll('%', '\\%');
				if (substringMatch && newValue) newValue = `%${newValue}%`;

				onChange?.(fieldName, newValue ? { [filterKey]: newValue } : {});
			}}
			data-testid={`${fieldName}-filter`}
		/>
	);
};
