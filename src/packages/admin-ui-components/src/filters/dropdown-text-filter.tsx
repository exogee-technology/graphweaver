import { useApolloClient } from '@apollo/client';
import { ComboBox, type ComboBoxOption, type LoadOptions } from '@exogee/graphweaver-ui';
import { Filter, useSchema, substringFilterForFields, toSelectOption } from '../index.js';
import { getFilterOptionsQuery } from '../documents/filters.js';
import { useCallback } from 'react';

export interface DropdownTextFilterProps {
	fieldName: string;
	entity: string;
	onChange?: (fieldName: string, newFilter: Filter) => void;
	filter?: Filter;
}

const PAGE_SIZE = 100;

export const DropdownTextFilter = ({
	fieldName,
	entity,
	onChange,
	filter,
}: DropdownTextFilterProps) => {
	const { entityByName } = useSchema();
	const apolloClient = useApolloClient();
	const entityType = entityByName(entity);
	const field = entityType?.fields.find((f) => f.name === fieldName);
	const currentFilterValue = (filter?.[`${fieldName}_in`] as string[]) ?? [];

	const handleOnChange = useCallback(
		(options?: ComboBoxOption<unknown>[]) => {
			const hasSelectedOptions = (options ?? [])?.length > 0;
			onChange?.(
				fieldName,
				hasSelectedOptions ? { [`${fieldName}_in`]: options?.map((option) => option.value) } : {}
			);
		},
		[fieldName, onChange]
	);

	const loadOptions = useCallback<LoadOptions<unknown>>(
		async ({ page, search }) => {
			if (!field) {
				console.warn(`Field '${fieldName}' not found in entity '${entity}', skipping data fetch.`);
				return [];
			}

			const query = getFilterOptionsQuery(entityType, fieldName);
			const orderByForQuery = { [fieldName]: 'ASC' };
			const searchFilter = search ? substringFilterForFields([field], search) : undefined;

			if (!query) {
				console.warn(
					`Query not found for field '${fieldName}' in entity '${entity}', skipping data fetch.`
				);
				return [];
			}

			const { data } = await apolloClient.query<{ result: any[] }>({
				query,
				variables: {
					filter: searchFilter || {},
					pagination: {
						orderBy: orderByForQuery,
						limit: PAGE_SIZE,
						offset: Math.max(0, (page - 1) * PAGE_SIZE),
					},
				},
			});

			return data.result.map((item: any) => ({
				label: item[fieldName] ? String(item[fieldName]) : 'notfound',
				value: item[fieldName],
			}));
		},
		[apolloClient, entityType, fieldName, field]
	);

	if (!field) return null;

	return (
		<ComboBox
			key={fieldName}
			multiple
			value={currentFilterValue.map(toSelectOption)}
			placeholder={fieldName}
			onChange={handleOnChange}
			searchable={!!field.filter?.options?.substringMatch}
			data-testid={`${fieldName}-filter`}
			loadOptions={loadOptions}
		/>
	);
};
