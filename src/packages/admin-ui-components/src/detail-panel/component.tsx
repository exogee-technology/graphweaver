import { FetchResult, useMutation, useQuery } from '@apollo/client';
import { Anchor, Center, Drawer, Loader } from '@mantine/core';
import { Button, Modal, notify } from '@exogee/graphweaver-ui';
import { Form, Formik, FormikHelpers, useField, useFormikContext } from 'formik';
import { useCallback, useEffect, useMemo, useState } from 'react';
import isEqual from 'react-fast-compare';
import { customFields as authCustomFields } from 'virtual:graphweaver-auth-ui-components';
import { customFields } from 'virtual:graphweaver-user-supplied-custom-fields';
import { useLocation, useParams, useSearchParams } from 'wouter';
import { DetailPanelFieldLabel } from '../detail-panel-field-label/index.js';
import { getEntityListQueryName } from '../documents/entity-list.js';
import { queryForEntityEdit } from '../documents/entity-edit.js';
import {
	AdminUIFilterType,
	CustomField,
	decodeSearchParams,
	DetailPanelInputComponentOption,
	Entity,
	EntityField,
	routeFor,
	unwrapGraphQLErrors,
	useSchema,
	useSelectedEntity,
} from '../utils/index.js';
import {
	BooleanField,
	DateField,
	EnumField,
	JSONField,
	LinkField,
	MediaField,
	RelationshipField,
	RelationshipCountField,
	RichTextField,
	TextField,
} from './fields/index.js';
import {
	generateCreateEntityMutation,
	generateUpdateEntityMutation,
} from '../documents/detail-panel.js';
import styles from './styles.module.css';
import { dataTransforms } from './use-data-transform.js';
import { isValueEmpty, parseValueForForm, transformValueForForm } from './util.js';

interface ResultBaseType {
	id: string;
	[x: string]: unknown;
}

export enum PanelMode {
	CREATE = 'CREATE',
	EDIT = 'EDIT',
}

const isFieldReadonly = (
	panelMode: PanelMode,
	entity: Entity,
	field: EntityField | CustomField<unknown>
) => {
	// Regardless of if we're creating or editing, IDs should always be read only
	// unless the entity has client generated primary keys.
	if (
		(field.type === 'ID' || field.type === 'ID!') &&
		!entity.attributes.clientGeneratedPrimaryKeys
	) {
		return true;
	}

	// If the entity as a whole is read only, then all fields should be read only.
	if (entity.attributes.isReadOnly) return true;

	// If we're editing and a field is read only, it should be shown as read only.
	// However if we're creating, we may need to write the value for the initial creation.
	if (panelMode !== PanelMode.CREATE && field.attributes?.isReadOnly) return true;

	return false;
};

/**
 * Filter out fields before submission. Don't include read only fields. Include fields that are required, or have been modified.
 *
 * @param initialValues - The initial values of the form.
 * @param values - The current values of the form.
 * @param entity - The entity of the current form
 */
const filterFieldsForSubmission = (
	initialValues: Record<string, any>,
	values: Record<string, any>,
	entity: Entity,
	panelMode: PanelMode
) => {
	const result: Record<string, any> = {};

	for (const [key, value] of Object.entries(values)) {
		const field = entity.fields.find((f) => f.name === key);
		const isRequired =
			panelMode === PanelMode.CREATE
				? field?.attributes?.isRequiredForCreate
				: field?.attributes?.isRequiredForUpdate;

		if (!isEqual(initialValues[key], value) || isRequired) {
			result[key] = value;
		}
	}

	return result;
};

const getField = ({
	entity,
	field,
	autoFocus,
	panelMode,
}: {
	entity: Entity;
	field: EntityField;
	autoFocus: boolean;
	panelMode: PanelMode;
}) => {
	// In Create mode, all readonly fields should be writeable except ID fields
	const isReadonly = isFieldReadonly(panelMode, entity, field);

	if (field.type === 'JSON') {
		return <JSONField name={field.name} autoFocus={autoFocus} disabled={isReadonly} />;
	}

	if (field.type === 'Boolean') {
		return <BooleanField field={field} autoFocus={autoFocus} disabled={isReadonly} />;
	}

	if (field.type === 'Date' || field.type === 'DateScalar') {
		return (
			<DateField
				field={field}
				filterType={
					field.type === 'DateScalar'
						? AdminUIFilterType.DATE_RANGE
						: AdminUIFilterType.DATE_TIME_RANGE
				}
				fieldType={field.type}
			/>
		);
	}

	if (field.type === 'GraphweaverMedia') {
		return <MediaField field={field} autoFocus={autoFocus} />;
	}

	if (field.relationshipType) {
		// For relationships with 'count' behaviour, always show count field (inherently read-only)
		if (field.relationshipBehaviour === 'count') {
			return <RelationshipCountField name={field.name} field={field} entity={entity} />;
		}

		// If the field is readonly and a relationship, show a link to the entity/entities
		if (isReadonly) {
			return <LinkField name={field.name} field={field} />;
		} else {
			return <RelationshipField name={field.name} field={field} autoFocus={autoFocus} />;
		}
	}

	const { enumByName } = useSchema();
	const enumObject = enumByName(field.type);
	if (enumObject) {
		return (
			<EnumField
				name={field.name}
				typeEnum={enumObject}
				multiple={field.isArray}
				autoFocus={autoFocus}
				disabled={isReadonly}
			/>
		);
	}

	if (
		field.detailPanelInputComponent?.name === DetailPanelInputComponentOption.RICH_TEXT ||
		field.detailPanelInputComponent?.name === DetailPanelInputComponentOption.MARKDOWN
	) {
		return (
			<RichTextField
				key={field.name}
				field={field}
				isReadOnly={!!isReadonly}
				options={field.detailPanelInputComponent?.options ?? {}}
				asMarkdown={
					field.detailPanelInputComponent?.name === DetailPanelInputComponentOption.MARKDOWN
				}
			/>
		);
	}

	const fieldType = field.type === 'Number' ? 'number' : 'text';

	return (
		<TextField name={field.name} type={fieldType} disabled={isReadonly} autoFocus={autoFocus} />
	);
};

const DetailField = ({
	entity,
	field,
	autoFocus,
	panelMode,
}: {
	entity: Entity;
	field: EntityField;
	autoFocus: boolean;
	panelMode: PanelMode;
}) => {
	const isRequired =
		panelMode === PanelMode.CREATE
			? field.attributes?.isRequiredForCreate
			: field.attributes?.isRequiredForUpdate;
	return (
		<div className={styles.detailField} data-testid={`detail-panel-field-${field.name}`}>
			<DetailPanelFieldLabel fieldName={field.name} required={isRequired} />

			{getField({ entity, field, autoFocus, panelMode })}
		</div>
	);
};

const CustomFieldComponent = ({
	field,
	entity,
	panelMode,
}: {
	field: CustomField;
	entity: Record<string, any>;
	panelMode: PanelMode;
}) => {
	const [_, meta, helpers] = useField(field.name);
	const formik = {
		meta,
		helpers,
	};

	return (
		<div className={styles.detailField} data-testid={`detail-panel-field-${field.name}`}>
			{field.component({ entity, context: 'detail-form', panelMode, formik })}
		</div>
	);
};

const PersistForm = ({ name }: { name: string }) => {
	const { values, isSubmitting, submitForm } = useFormikContext();

	useEffect(() => {
		// Check if we have saved session form state and auto-submit after auth step-up
		const savedSessionState = window.sessionStorage.getItem(name);
		if (savedSessionState && !isSubmitting) void submitForm();
	}, []);

	useEffect(() => {
		// As we are about to submit save the session data in case we need it after auth step-up
		if (values && isSubmitting) window.sessionStorage.setItem(name, JSON.stringify(values));
	}, [values, isSubmitting]);

	return null;
};

const DetailForm = ({
	initialValues,
	entity,
	detailFields,
	onCancel,
	onSubmit,
	persistName,
	isReadOnly,
	panelMode,
}: {
	initialValues: Record<string, any>;
	entity: Entity;
	detailFields: (EntityField | CustomField)[];
	onSubmit: (values: any, actions: FormikHelpers<any>) => void | Promise<unknown>;
	onCancel: () => void;
	persistName: string;
	isReadOnly?: boolean;
	panelMode: PanelMode;
}) => {
	// We need to validate the form for required fields before submitting
	const validate = useCallback(
		(values: any) => {
			const errors: Record<string, string> = {};
			for (const field of detailFields) {
				const isRequired =
					panelMode === PanelMode.CREATE
						? field.attributes?.isRequiredForCreate
						: field.attributes?.isRequiredForUpdate;
				if (
					isRequired &&
					field.type !== 'ID' &&
					field.type !== 'ID!' &&
					field.type !== 'custom' &&
					isValueEmpty(values[field.name])
				) {
					errors[field.name] = 'Field is Required';
				}

				if (field.type === 'JSON' && values[field.name]) {
					// Let's ensure we can parse the JSON.
					try {
						JSON.parse(values[field.name]);
					} catch (error) {
						console.error(error);
						errors[field.name] = 'Invalid JSON';
					}
				}
			}

			const groupedByError: Record<string, string[]> = {};
			for (const [field, error] of Object.entries(errors)) {
				if (!groupedByError[error]) groupedByError[error] = [];
				groupedByError[error].push(field);
			}
			const message = Object.entries(groupedByError)
				.map(([error, fields]) => `Error ${error}: ${fields.join(', ')}`)
				.join('\n');

			// TODO EXOGW-150: instead of using toast, we should use a formik error message on the form itself
			if (message) notify.error(message, { autoClose: 5000 });

			return errors;
		},
		[detailFields]
	);

	// Form fields can modify the data that's saved in form data before it goes up to
	// get submitted. This allows them to work in whatever format is easiest for them
	// but be in control of exactly what gets sent to the server.
	const submit = useCallback(
		async (values: any, actions: FormikHelpers<any>) => {
			try {
				const transformedValues = filterFieldsForSubmission(
					initialValues,
					values,
					entity,
					panelMode
				);

				for (const transform of Object.values(dataTransforms)) {
					transformedValues[transform.field.name] = await transform.transform(
						transformedValues[transform.field.name]
					);
				}

				await onSubmit(transformedValues, actions);
			} catch (error: any) {
				console.error(error);
				notify.error(error.message);
			}
		},
		[dataTransforms]
	);

	const firstEditableField = detailFields.find(
		(field) => !isFieldReadonly(panelMode, entity, field)
	);

	return (
		<Formik
			validate={validate}
			validateOnChange={false} // We don't want to validate on change because it will trigger a toast message on every keystroke
			validateOnBlur={false} // We don't want to validate on blur because it will trigger a toast message
			initialValues={initialValues}
			onSubmit={submit}
			onReset={onCancel}
		>
			{({ isSubmitting }) => {
				return (
					<Form className={styles.detailFormContainer}>
						<div className={styles.detailFieldList}>
							{detailFields.map((field) => {
								if (field.hideInDetailForm) return null;
								else if (field.type === 'custom') {
									return (
										<CustomFieldComponent
											key={field.name}
											field={field as CustomField}
											entity={initialValues}
											panelMode={panelMode}
										/>
									);
								} else {
									return (
										<DetailField
											key={field.name}
											entity={entity}
											field={field}
											autoFocus={field === firstEditableField}
											panelMode={panelMode}
										/>
									);
								}
							})}
							<div className={styles.detailButtonContainer}>
								<Button type="reset" variant="default" disabled={isSubmitting}>
									Cancel
								</Button>
								<Button
									type="submit"
									disabled={isSubmitting || !!isReadOnly}
									loading={isSubmitting}
								>
									Save
								</Button>
							</div>
						</div>
						<PersistForm name={persistName} />
					</Form>
				);
			}}
		</Formik>
	);
};

// The route only changes its params when another row is chosen, so the panel would stay mounted
// with its open state and saved session state from the previous record. If a row is clicked while
// the drawer is sliding out, that leaves the new record's drawer closed. Remount for each record.
export const DetailPanel = () => {
	const { id, entity } = useParams();
	return <DetailPanelForRecord key={`${entity}/${id}`} />;
};

const DetailPanelForRecord = () => {
	const [open, setOpen] = useState(false);
	const [search, setSearchParams] = useSearchParams();

	const modalRedirectUrl = search.get('modalRedirectUrl');

	const { id, entity } = useParams();
	const [, setLocation] = useLocation();
	const { selectedEntity } = useSelectedEntity();
	const { entityByName, entityByType } = useSchema();

	if (!selectedEntity) throw new Error('There should always be a selected entity at this point.');

	const panelMode = id === 'graphweaver-admin-new-entity' ? PanelMode.CREATE : PanelMode.EDIT;

	const { data, loading, error } = useQuery<{ result: ResultBaseType }>(
		queryForEntityEdit(selectedEntity, entityByName),
		{
			variables: { id },
			skip: panelMode === PanelMode.CREATE,
		}
	);

	const onClose = () => {
		const path = window.location.pathname;
		const entityName = selectedEntity.name;

		//@todo - this is a hack, need to figure out how to remove this function when the entity changes.
		// This pattern checks that the entity name exists between two forward slashes
		const regexPattern = new RegExp(`/${entityName}/`);
		// If the path does not include the entity name, then we've already moved to a different entity
		// Navigate to the current path to close the overlay
		if (!regexPattern.test(path)) {
			setLocation(path);
			return;
		}

		const { filters, sort } = decodeSearchParams(search);
		setLocation(routeFor({ entity: selectedEntity, filters, sort }));
	};

	const customFieldsToShow =
		customFields?.get(selectedEntity.name) || authCustomFields?.get(selectedEntity.name) || [];

	const formFields: EntityField[] = selectedEntity.fields.filter((field) => {
		// Don't expose control of the primary key field
		if (field.relationshipType && field.name === selectedEntity.primaryKeyField) return false;

		// And we want to filter out any fields that will be overridden with custom fields.
		if (customFieldsToShow.find((customField) => customField.name === field.name)) return false;

		// Otherwise we're all good.
		return true;
	});

	// Merge in the custom fields to the existing fields taking into account any supplied index
	for (const field of customFieldsToShow) {
		formFields.splice(field.index ?? formFields.length, 0, field);
	}

	const persistName = `gw-${entity}-${id}`.toLowerCase();
	const savedSessionState = useMemo((): ResultBaseType | undefined => {
		const maybeState = window.sessionStorage.getItem(persistName);
		if (maybeState && maybeState !== null) {
			return JSON.parse(maybeState);
		}
		return undefined;
	}, []);

	const initialValues = formFields.reduce(
		(acc, field) => {
			const result = savedSessionState ?? data?.result;

			// For relationship fields with count behaviour, the GraphQL field name is different
			const queryFieldName =
				field.relationshipType && field.relationshipBehaviour === 'count'
					? `${field.name}_aggregate`
					: field.name;

			const value = parseValueForForm(field.type, result?.[queryFieldName as keyof typeof result]);
			const transformedValue = transformValueForForm(field, value, entityByType);
			acc[field.name] = transformedValue ?? field.initialValue ?? undefined;

			return acc;
		},
		{} as Record<string, any>
	);

	const [updateEntity] = useMutation(generateUpdateEntityMutation(selectedEntity, entityByType));
	const [createEntity] = useMutation(generateCreateEntityMutation(selectedEntity, entityByType));

	// Open after mounting so the drawer slides in, rather than appearing already open.
	useEffect(() => setOpen(true), []);

	// Navigating away unmounts the panel, so wait for the drawer to slide out first.
	const closeModal = () => {
		clearSessionState();
		setOpen(false);
	};

	const navigateToDetailForEntity = (id?: string) => {
		if (!id) return;
		setLocation(routeFor({ entity: selectedEntity, id }));
	};

	const handleOnSubmit = async (values: any, actions: FormikHelpers<any>) => {
		try {
			let result: FetchResult | undefined = undefined;

			try {
				const options = {
					variables: {
						input: values,
					},
					refetchQueries: [getEntityListQueryName(selectedEntity)],
				};

				result =
					panelMode === PanelMode.EDIT ? await updateEntity(options) : await createEntity(options);
			} catch (error: any) {
				console.error(error);
				return notify.error(unwrapGraphQLErrors(error), { autoClose: 5000 });
			}

			if (!result?.data) {
				return notify.error('No data received in response', { autoClose: 5000 });
			}

			clearSessionState();
			onClose();

			const entityname = `${panelMode === PanelMode.EDIT ? 'update' : 'create'}${
				selectedEntity.name
			}`;

			notify.success(
				<>
					Item{' '}
					<Anchor
						component="button"
						type="button"
						inherit
						underline="always"
						onClick={() =>
							navigateToDetailForEntity(result.data?.[entityname][selectedEntity.primaryKeyField])
						}
					>
						{selectedEntity.summaryField
							? `${result.data?.[entityname][selectedEntity.primaryKeyField]} ${
									result.data?.[entityname]?.[selectedEntity.summaryField]
								}`
							: result.data?.[entityname][selectedEntity.primaryKeyField]}
					</Anchor>{' '}
					has been successfully {panelMode === PanelMode.EDIT ? 'updated' : 'created'}.
				</>,
				{ autoClose: 10_000 }
			);
		} catch (error: unknown) {
			console.error(error);
			notify.error(String(error), { autoClose: 5000 });
		} finally {
			actions.setSubmitting(false);
		}
	};

	const clearSessionState = () => {
		window.sessionStorage.removeItem(persistName);
	};

	const handleConfirmLeave = () => {
		if (!modalRedirectUrl) return;

		setLocation(modalRedirectUrl, { replace: true });
	};

	const handleCancelLeave = () => {
		// Close the unsaved changes modal via clearing the modalRedirectUrl
		setSearchParams({ modalRedirectUrl: '' });
	};

	return (
		<>
			<Drawer
				key={selectedEntity.name}
				opened={open}
				onClose={closeModal}
				onExitTransitionEnd={onClose}
				position="right"
				size="min(500px, 100vw)"
				padding={30}
				classNames={{ title: styles.drawerTitle, body: styles.drawerBody }}
				title={selectedEntity.name}
			>
				{loading ? (
					<Center p="xl">
						<Loader data-testid="spinner" />
					</Center>
				) : error || data?.result === null ? (
					<p>Failed to load entity.</p>
				) : (
					<DetailForm
						initialValues={initialValues}
						detailFields={formFields}
						entity={selectedEntity}
						onCancel={closeModal}
						onSubmit={handleOnSubmit}
						persistName={persistName}
						isReadOnly={selectedEntity.attributes.isReadOnly}
						panelMode={panelMode}
					/>
				)}
			</Drawer>
			<Modal
				opened={!!modalRedirectUrl}
				onClose={handleCancelLeave}
				withCloseButton={false}
				title="You have unsaved changes"
				footer={
					<>
						<Button variant="default" onClick={handleCancelLeave}>
							Cancel
						</Button>
						<Button color="red" onClick={handleConfirmLeave}>
							Discard Changes
						</Button>
					</>
				}
			>
				Are you sure you want to leave this entity? Your changes will not be saved.
			</Modal>
		</>
	);
};
