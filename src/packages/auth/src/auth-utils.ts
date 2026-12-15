import {
	ArgumentSource,
	CreateOrUpdateInput,
	Filter,
	graphweaverMetadata,
	isEntityMetadata,
} from '@exogee/graphweaver';
import { logger, safeErrorLog } from '@exogee/logger';
import { ForbiddenError } from './graphql-errors.js';

import {
	getAuthorizationContext,
	getRolesFromAuthorizationContext,
} from './authorization-context.js';
import { FieldLocation, RestrictedFieldError } from './errors.js';
import {
	AclMap,
	buildAccessControlEntryForUser,
	buildFieldAccessControlEntryForUser,
	accessFilterHasUnsetValues,
	evaluateAccessControlValue,
} from './helper-functions.js';
import {
	AccessControlList,
	AccessType,
	AuthorizationContext,
	BASE_ROLE_EVERYONE,
	ConsolidatedAccessControlEntry,
	ConsolidatedAccessControlValue,
} from './types.js';

export const GENERIC_AUTH_ERROR_MESSAGE = 'Forbidden';

export const isPopulatedFilter = <G>(filter: boolean | Filter<G>): filter is Filter<G> =>
	filter && Object.keys(filter).length > 0;

export const getACL = (gqlEntityTypeName: string) => {
	const acl = AclMap.get(gqlEntityTypeName);
	if (!acl) {
		logger.trace(`An attempt to access entity '${gqlEntityTypeName}' was blocked. No ACL found.`);
		throw new ForbiddenError(GENERIC_AUTH_ERROR_MESSAGE);
	}
	return acl;
};

export const assertUserCanPerformRequestedAction = async (
	acl: Partial<AccessControlList<any, any>>,
	requiredPermission: AccessType
) => {
	// Check whether the user can perform the request type of action at all,
	// before evaluating any (more expensive) permissions filters
	await assertObjectLevelPermissions(
		buildAccessControlEntryForUser(acl, getRolesFromAuthorizationContext()),
		requiredPermission
	);
};

export type FieldDetails = {
	name: string;
	location: FieldLocation;
	/** The argument the field was sent in, as the client sent it, when it was sent in one. */
	argument?: ArgumentSource;
};

export const assertUserHasAccessToField = <TContext extends AuthorizationContext>({
	field,
	entityName,
	context,
	accessType,
}: {
	field: FieldDetails;
	entityName: string;
	context: TContext;
	accessType: AccessType;
}) => {
	const roles = [...getRolesFromAuthorizationContext(), BASE_ROLE_EVERYONE];
	const acl = getACL(entityName);
	const result = buildFieldAccessControlEntryForUser(acl, roles, context);

	const restrictedFields = result[accessType];
	if (!restrictedFields) return;

	if (restrictedFields.has(field.name)) {
		logger.error(
			restrictedFields,
			`User does not have access to field: '${field.name}' on ${entityName} entity`
		);

		throw new RestrictedFieldError(entityName, field);
	}
};

export const getAccessFilter = async (
	acl: Partial<AccessControlList<any, any>>,
	requiredPermission: AccessType
) => {
	const consolidatedAclEntry = buildAccessControlEntryForUser(
		acl,
		getRolesFromAuthorizationContext()
	);

	const readEntry = consolidatedAclEntry[requiredPermission];
	if (!readEntry) {
		logger.trace(
			`Raising ForbiddenError: User does not have ${requiredPermission} access on this entity`
		);
		throw new ForbiddenError(GENERIC_AUTH_ERROR_MESSAGE);
	}

	// If there are conditional permission filters, augment the supplied filter with them
	return evaluateAccessControlValue(readEntry);
};

/**
 * Infer the access type implied by a nested relationship input node.
 * Uses the related entity's primary key field (defaults to `id`) so entities with
 * non-`id` PKs (e.g. `{ appId }`) are classified the same way as `{ id }` links.
 * Aligns with `getRelationshipAccessTypeForArg` in the before-create ACL hook.
 */
export const requiredPermissionsForAction = (
	intent: any,
	primaryKeyField: string = 'id'
): AccessType => {
	const keys = Object.keys(intent);
	const length = keys.length;
	const primaryKeyValue = intent?.[primaryKeyField];

	if (length === 1 && primaryKeyValue !== undefined) {
		return AccessType.Read;
	} else if (length > 1 && primaryKeyValue !== undefined) {
		return AccessType.Update;
	} else if (length > 0 && primaryKeyValue === undefined) {
		return AccessType.Create;
	}

	logger.trace(
		'Raising ForbiddenError: User did not have sufficient privileges for the desired action'
	);
	throw new ForbiddenError(GENERIC_AUTH_ERROR_MESSAGE);
};

const permissionsErrorHandler = (error: any) => {
	if (error.name === 'NotFoundError') {
		logger.trace(
			'Raising ForbiddenError: Could not find object in database (likely because a query did not pass a permission filter)'
		);
	}
	throw new ForbiddenError(GENERIC_AUTH_ERROR_MESSAGE);
};

const assertAccessControlValueNotEmpty = async <G, TContext extends AuthorizationContext>(
	acv: ConsolidatedAccessControlValue<G, TContext> | undefined
) => {
	if (!(acv === true || acv !== undefined)) {
		logger.trace('Raising ForbiddenError: Access control value is either false or not defined.');
		throw new ForbiddenError(GENERIC_AUTH_ERROR_MESSAGE);
	}
	if (Array.isArray(acv) && acv.length === 0) {
		logger.trace('Raising ForbiddenError: Access control value is an empty array.');
		throw new ForbiddenError(GENERIC_AUTH_ERROR_MESSAGE);
	}
	if (Array.isArray(acv)) {
		const authContext = getAuthorizationContext();

		if (!authContext) {
			throw new Error('Authorisation context provider not initialised');
		}

		// Let's resolve the filter functions and check if any of them return false or undefined
		const filterFunctions = acv.map(async (value) => value(authContext as TContext));
		const resolvedFilterFunctions =
			await Promise.allSettled<Promise<boolean | Filter<G>>>(filterFunctions);

		// Filter rejections and log them
		resolvedFilterFunctions
			.filter(
				(filter): filter is { status: 'rejected'; reason: string } => filter.status === 'rejected'
			)
			.forEach((filter) =>
				logger.error({ reason: filter.reason }, 'Error while evaluating permissions filter')
			);

		// If any of the filters returned false or undefined, or a filter with a value that is not
		// set, we should reject the request
		const hasAccess = resolvedFilterFunctions.every(
			(filter) =>
				filter.status === 'fulfilled' &&
				(filter.value === true ||
					(isPopulatedFilter(filter.value) && !accessFilterHasUnsetValues(filter.value)))
		);

		if (!hasAccess) {
			logger.trace(
				'Raising ForbiddenError: A filter function returned false or undefined, so the request is rejected.'
			);
			throw new ForbiddenError(GENERIC_AUTH_ERROR_MESSAGE);
		}
	}
};

export const assertObjectLevelPermissions = async <G, TContext extends AuthorizationContext>(
	userPermission: ConsolidatedAccessControlEntry<G, TContext>,
	requiredPermission: AccessType
) => assertAccessControlValueNotEmpty(userPermission[requiredPermission]);

export async function checkEntityPermission<G = unknown, D = unknown>(
	entityName: string,
	id: string | number,
	accessType: AccessType,
	transactional: boolean
) {
	const acl = getACL(entityName);
	const accessControlEntry = buildAccessControlEntryForUser(
		acl,
		getRolesFromAuthorizationContext()
	);

	const accessControlValue = accessControlEntry[accessType];
	if (accessControlValue === true) {
		// User has been explicitly granted full access for this entity and access type
		return;
	}
	if (accessControlValue === undefined) {
		// No access has been granted for this operation
		logger.trace(
			'Raising ForbiddenError: User does not have any permissions on this entity for this access type'
		);
		throw new ForbiddenError(GENERIC_AUTH_ERROR_MESSAGE);
	}

	const accessFilter = await evaluateAccessControlValue(accessControlValue);

	const entityMetadata = graphweaverMetadata.getEntityByName<G, D>(entityName);
	if (!entityMetadata) throw new Error(`Could not locate metadata for '${entityName}' entity.`);
	const primaryKeyField = graphweaverMetadata.primaryKeyFieldForEntity(entityMetadata);

	// Some filters will work by filtering by ID so we need to check that they match. IDs from
	// GraphQL input are strings, so compare them as strings.
	if (
		Object.hasOwn(Object(accessFilter), primaryKeyField) &&
		String(Object(accessFilter)[primaryKeyField]) !== String(id)
	) {
		logger.trace('Raising ForbiddenError: Request rejected because ID based filter did not match');
		throw new ForbiddenError(GENERIC_AUTH_ERROR_MESSAGE);
	}

	// All the easy checks have been performed, go ahead and run the filter against the DB
	const where = {
		_and: [{ [primaryKeyField]: id }, accessFilter],
	};

	// If we've made it down here, we need to assert that this is all happening within a transaction
	// or it's possible we'll do a partial write before we discover they were trying to do something
	// they shouldn't be allowed to do.
	//
	// We don't want this check higher up, because it should only be applied if they've actually configured
	// row level security ACLs.
	if (!transactional) {
		logger.error(
			'Row Level Security can only be applied within a transaction and this hook is not transactional.'
		);
		throw new Error(GENERIC_AUTH_ERROR_MESSAGE);
	}

	try {
		const { provider } = graphweaverMetadata.getEntityByName(entityName) ?? {};
		if (!provider) {
			logger.trace(
				`Entity '${entityName}' has no configured provider. Can't check in DB, so this user is not allowed to access the record. If you want to allow access for this entity, it either needs a provider, or it needs to use a simple filter.`
			);
			throw new ForbiddenError(GENERIC_AUTH_ERROR_MESSAGE);
		}

		const result = await provider?.findOne(where);
		if (!result) {
			logger.trace('Raising ForbiddenError: User is not allowed to access this record');
			throw new ForbiddenError(GENERIC_AUTH_ERROR_MESSAGE);
		}
	} catch (error) {
		safeErrorLog(logger, error, 'Error while checking entity permissions');
		if ((error as any).message === GENERIC_AUTH_ERROR_MESSAGE) {
			throw error;
		}
		throw new Error('An unexpected error has occurred', { cause: error });
	}
}

export async function checkAuthorization<G = unknown>(
	entityName: string,
	id: string | number,
	requestInput: CreateOrUpdateInput<G>,
	requiredPermission: AccessType,
	transactional: boolean
) {
	logger.trace({ entityName, id, requestInput, requiredPermission }, 'Entering checkAuthorization');

	// Get ACL first
	const acl = getACL(entityName);
	const meta = graphweaverMetadata.getEntityByName(entityName);

	logger.trace('Checking whether user can perform requested action.');

	// Check whether the user can perform the request type of action at all,
	// before evaluating any (more expensive) permissions filters
	await assertUserCanPerformRequestedAction(acl, requiredPermission);

	logger.trace('They can, now checking entity permissions.');

	// Now check whether the root entity passes permissions filters (if set)
	await checkEntityPermission(entityName, id, requiredPermission, transactional);

	// Recurse through the list
	const relatedEntityAuthChecks: Promise<any>[] = [];
	const entries = Object.entries(requestInput);

	for (const [key, value] of entries) {
		// Check whether this property was in the request payload.
		// Also filter out Scalar values as these have already been
		// checked above in the call to checkFilterPerms
		if (checkPayloadAndFilterScalarsAndDates(requestInput, key, value)) {
			continue;
		}

		// If we are here then we have an array or an object. Let's see if its a related entity.
		const relatedEntity = meta?.fields[key]?.getType();
		const relatedEntityMetadata = graphweaverMetadata.metadataForType(relatedEntity);

		if (isEntityMetadata(relatedEntityMetadata)) {
			// Now we have a related entity, let's check and make sure we have permission

			// If a to-many relationship is being reset to an empty array, we don't need to check permissions
			if (Array.isArray(value) && value.length === 0) {
				continue;
			}

			const relatedPrimaryKeyField =
				graphweaverMetadata.primaryKeyFieldForEntity(relatedEntityMetadata);
			const values = Array.isArray(value) ? value : [value];
			for (const item of values) {
				const relatedId = item[relatedPrimaryKeyField];

				// We only check the nested inputs with primary keys, this is because if there was no PK
				// supplied in the input args then the entity has been created in the data source.
				// The creation hook will be triggered for that entity and the permissions checked
				if (relatedId) {
					const accessType = requiredPermissionsForAction(item, relatedPrimaryKeyField);
					relatedEntityAuthChecks.push(
						checkAuthorization(
							relatedEntityMetadata.name,
							relatedId,
							item,
							accessType,
							transactional
						)
					);
				}
			}
		}
	}

	try {
		await Promise.all(relatedEntityAuthChecks);
	} catch (e) {
		logger.info(e, 'Permission check failed');
		permissionsErrorHandler(e);
	}

	logger.trace('Leaving checkAuthorization, auth passed.');
}

const checkPayloadAndFilterScalarsAndDates = (requestInput: any, key: string, value: any) => {
	return (
		// If the request input is null then we don't need to check for related references and collections
		requestInput === null ||
		// Check whether this property was not in the request payload
		!Object.keys(requestInput).includes(key) ||
		// Check scalar values as these have already been
		// checked above in the call to checkFilterPermsForReference
		['string', 'number', 'boolean'].includes(typeof value) ||
		value === null ||
		value === undefined ||
		value instanceof Date
	);
};
