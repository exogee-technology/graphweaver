import { MultiSelect } from '@mantine/core';

import { Filter, useSchema } from '../utils/index.js';

export interface EnumFilterProps {
	fieldName: string;
	entity: string;
	onChange?: (fieldName: string, newFilter: Filter) => void;
	filter?: Filter;
}

export const EnumFilter = ({ fieldName, entity, onChange, filter }: EnumFilterProps) => {
	const { entityByName, enumByName } = useSchema();
	const field = entityByName(entity)?.fields.find((f) => f.name === fieldName);
	const data = field ? enumByName(field.type).values.map(({ name }) => name) : [];
	const currentFilterValue = (filter?.[`${fieldName}_in`] as string[]) ?? [];

	return (
		<MultiSelect
			key={fieldName}
			data={data}
			value={currentFilterValue}
			placeholder={currentFilterValue.length === 0 ? fieldName : undefined}
			onChange={(selected) =>
				onChange?.(fieldName, selected.length > 0 ? { [`${fieldName}_in`]: selected } : {})
			}
			searchable
			clearable
			wrapperProps={{ 'data-testid': `${fieldName}-filter` }}
		/>
	);
};
