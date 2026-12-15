import { graphweaverMetadata } from '@exogee/graphweaver';

import { ApolloError } from './graphql-errors.js';
import { AuthenticationMethod } from './types.js';
import { FieldDetails } from './auth-utils.js';
import { unknownInputFieldError } from './unknown-input-field.js';

export { AuthenticationError, ForbiddenError, ValidationError } from './graphql-errors.js';

export enum ErrorCodes {
	CHALLENGE = 'CHALLENGE',
	FORBIDDEN = 'FORBIDDEN',
}

export class ChallengeError extends ApolloError {
	declare readonly extensions: {
		code: ErrorCodes.CHALLENGE;
		providers: AuthenticationMethod[];
	};

	constructor(
		message: string,
		extensions: {
			code?: ErrorCodes.CHALLENGE;
			providers: AuthenticationMethod[];
		}
	) {
		super(message, ErrorCodes.CHALLENGE, extensions);
		this.name = 'ChallengeError';
	}
}

enum RestrictedFieldErrorCode {
	GRAPHQL_VALIDATION_FAILED = 'GRAPHQL_VALIDATION_FAILED',
	BAD_USER_INPUT = 'BAD_USER_INPUT',
}

export enum FieldLocation {
	FIELD = 'FIELD',
	FILTER = 'FILTER',
	NESTED_FILTER = 'NESTED_FILTER',
	INPUT = 'INPUT',
}

// The error graphql gives when a client sends a field that doesn't exist on an input type, built
// from what the client sent with the restricted field left out of the entity's input types.
const unknownInputFieldMessage = (entityName: string, field: FieldDetails) => {
	const entity = graphweaverMetadata.getEntityByName(entityName);
	if (!entity || !field.argument) return undefined;

	const inputTypes = new Set([
		`${entity.plural}ListFilter`,
		`${entity.name}InsertInput`,
		`${entity.name}UpdateInput`,
		`${entity.name}CreateOrUpdateInput`,
	]);
	const error = unknownInputFieldError(field.argument, inputTypes, field.name);
	if (!error) return undefined;

	// graphql rejects a variable while reading the variables, and a literal while validating the operation.
	return {
		message: error.message,
		code: error.fromVariable
			? RestrictedFieldErrorCode.BAD_USER_INPUT
			: RestrictedFieldErrorCode.GRAPHQL_VALIDATION_FAILED,
	};
};

// A restricted field gets the error a field that doesn't exist would get, so that clients can't
// learn it's there.
const restrictedFieldMessage = (entityName: string, field: FieldDetails) => {
	switch (field.location) {
		case FieldLocation.FIELD:
			return {
				message: `Cannot query field "${field.name}" on type "${entityName}". [Suggestion hidden]?`,
				code: RestrictedFieldErrorCode.GRAPHQL_VALIDATION_FAILED,
			};
		case FieldLocation.NESTED_FILTER:
		case FieldLocation.FILTER: {
			const entity = graphweaverMetadata.getEntityByName(entityName);
			return (
				unknownInputFieldMessage(entityName, field) ?? {
					message: `Expected value of type "${entity?.plural ?? entityName}ListFilter" not to include unknown field "${field.name}".`,
					code:
						field.location === FieldLocation.NESTED_FILTER
							? RestrictedFieldErrorCode.GRAPHQL_VALIDATION_FAILED
							: RestrictedFieldErrorCode.BAD_USER_INPUT,
				}
			);
		}
		case FieldLocation.INPUT:
			return (
				unknownInputFieldMessage(entityName, field) ?? {
					message: `Expected value of type "${entityName}" not to include unknown field "${field.name}".`,
					code: RestrictedFieldErrorCode.BAD_USER_INPUT,
				}
			);
		default:
			throw new Error(`Unknown field location: ${field.location}`);
	}
};

export class RestrictedFieldError extends ApolloError {
	constructor(entityName: string, field: FieldDetails) {
		const { message, code } = restrictedFieldMessage(entityName, field);
		super(message, code, { isRestrictedFieldError: true });
		this.name = 'RestrictedFieldError';
	}
}
