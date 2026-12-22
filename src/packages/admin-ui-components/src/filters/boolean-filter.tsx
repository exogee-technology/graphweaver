import { Select } from '@mantine/core';

import { Filter } from '../index.js';

export interface BooleanFilterProps {
	fieldName: string;
	entity: string; // Not used but added to conform to API
	onChange?: (fieldName: string, newFilter: Filter) => void;
	filter?: Filter;
}

export const BooleanFilter = ({ fieldName, onChange, filter }: BooleanFilterProps) => (
	<Select
		key={fieldName}
		data={['true', 'false']}
		value={filter?.[fieldName] !== undefined ? String(filter[fieldName]) : null}
		placeholder={fieldName}
		onChange={(selected) =>
			onChange?.(fieldName, selected === null ? {} : { [fieldName]: selected === 'true' })
		}
		clearable
		wrapperProps={{ 'data-testid': `${fieldName}-filter` }}
	/>
);
