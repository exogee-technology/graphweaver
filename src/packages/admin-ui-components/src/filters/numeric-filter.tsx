import { NumberInput } from '@mantine/core';

import { Filter } from '../index.js';

export interface NumericFilterProps {
	fieldName: string;
	entity: string; // Unused but defined for a consistent API
	onChange?: (fieldName: string, newFilter: Filter) => void;
	filter?: Filter;
}

export const NumericFilter = ({ fieldName, onChange, filter }: NumericFilterProps) => (
	<NumberInput
		key={fieldName}
		hideControls
		placeholder={fieldName}
		value={(filter?.[fieldName] as number | undefined) ?? ''}
		onChange={(newValue) =>
			onChange?.(fieldName, newValue === '' ? {} : { [fieldName]: Number(newValue) })
		}
		data-testid={`${fieldName}-filter`}
	/>
);
