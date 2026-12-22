import { useApolloClient } from '@apollo/client';
import { useField } from 'formik';

import { ComboBox, type ComboBoxOption, type LoadOptions } from '@exogee/graphweaver-ui';
import { useMemo, useCallback } from 'react';

import { EntityField, substringFilterForFields, useSchema } from '../../utils/index.js';
import { getRelationshipQuery } from '../../documents/detail-panel.js';
import { useDataTransform } from '../use-data-transform.js';
import { getFieldId } from '../util.js';

const PAGE_SIZE = 100;

const isMultiple = (field: EntityField) =>
	field.relationshipType === 'ONE_TO_MANY' || field.relationshipType === 'MANY_TO_MANY';

export const RelationshipField = ({
	name,
	field,
	autoFocus,
}: {
	name: string;
	field: EntityField;
	autoFocus: boolean;
}) => {
	const apolloClient = useApolloClient();
	const [{ value }, _, helpers] = useField({ name, multiple: false });
	const { entityByType } = useSchema();
	const relatedEntity = entityByType(field.type);
	const fieldId = getFieldId(name);

	// The form data works with select options for ease of management / display,
	// but when we go to the server, we need to convert these to the correct format
	// so that we don't trigger an update on the server of the related entity when
	// we're only changing the foreign key.
	useDataTransform({
		field,
		transform: async (value: unknown) => {
			if (value === null || value === undefined) {
				return value;
			}

			let arrayifiedValue = value;
			if (!Array.isArray(arrayifiedValue)) arrayifiedValue = [value];

			const mappedResults = (arrayifiedValue as ComboBoxOption<unknown>[]).map((item) => ({
				// NOTE: Just the ID should be fine to create a valid link record
				[relatedEntity.primaryKeyField]: item.value,
			}));

			return isMultiple(field) ? mappedResults : mappedResults[0];
		},
	});

	const summaryFieldName = relatedEntity.summaryField || relatedEntity.primaryKeyField;
	const summaryFieldMetadata = relatedEntity.fields.find((f) => f.name === summaryFieldName);

	// Create searchable fields array for the utility function
	const searchableFields = useMemo(() => {
		if (summaryFieldMetadata?.filter?.options?.substringMatch) {
			return [summaryFieldMetadata];
		}
		return [];
	}, [summaryFieldMetadata]);

	// Fetches a page of related entities for infinite scroll and search
	const loadOptions = useCallback<LoadOptions<unknown>>(
		async ({ page, search }) => {
			const query = getRelationshipQuery(relatedEntity);

			const orderByForQuery = relatedEntity.summaryField
				? { [relatedEntity.summaryField]: 'ASC' }
				: { [relatedEntity.primaryKeyField]: 'ASC' };

			const generatedFilter = substringFilterForFields(searchableFields, search);

			const { data } = await apolloClient.query<{ result: any[] }>({
				query,
				variables: {
					filter: generatedFilter,
					pagination: {
						orderBy: orderByForQuery,
						limit: PAGE_SIZE,
						offset: Math.max(0, (page - 1) * PAGE_SIZE),
					},
				},
			});

			return data.result.map((item: any) => {
				const labelField = summaryFieldName;
				return {
					label: labelField ? String(item[labelField]) : 'notfound',
					value: item[relatedEntity.primaryKeyField],
				};
			});
		},
		[relatedEntity, apolloClient, summaryFieldName, searchableFields]
	);

	// Normalize the value to ensure it has proper option structure
	const normalizedValue = useMemo((): ComboBoxOption<unknown>[] => {
		if (!value) return [];

		const arrayifiedValue = Array.isArray(value) ? value : [value];

		return arrayifiedValue.map((item) => {
			// If item is already an option with both value and label, use it
			if (item && typeof item === 'object' && 'value' in item && 'label' in item) {
				return { value: item.value, label: String(item.label) };
			}

			// If item is just a value (primary key), we can't find the label without options
			// So we'll use the value as the label for now
			return { value: item, label: String(item) };
		});
	}, [value]);

	const searchable = searchableFields.length > 0;

	if (isMultiple(field)) {
		return (
			<ComboBox
				key={name}
				multiple
				value={normalizedValue}
				onChange={(selected) => void helpers.setValue(selected)}
				autoFocus={autoFocus}
				searchable={searchable}
				id={fieldId}
				loadOptions={loadOptions}
			/>
		);
	}

	return (
		<ComboBox
			key={name}
			value={normalizedValue[0] ?? null}
			onChange={(selected) => void helpers.setValue(selected)}
			clearable
			autoFocus={autoFocus}
			searchable={searchable}
			id={fieldId}
			loadOptions={loadOptions}
		/>
	);
};
