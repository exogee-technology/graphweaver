import { graphweaverMetadata } from '@exogee/graphweaver';

import { ApolloError } from './graphql-errors';
import { AuthenticationMethod } from './types';
import { FieldDetails } from './auth-utils';

export { AuthenticationError, ForbiddenError, ValidationError } from './graphql-errors';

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

const restrictedFieldMessage = (entityName: string, field: FieldDetails) => {
	switch (field.location) {
		case FieldLocation.FIELD:
			return {
				message: `Cannot query field "${field.name}" on type "${entityName}". [Suggestion hidden]?`,
				code: RestrictedFieldErrorCode.GRAPHQL_VALIDATION_FAILED,
			};
		case FieldLocation.NESTED_FILTER: {
			const entity = graphweaverMetadata.getEntityByName(entityName);
			return {
				message: `Field "${field.name}" is not defined by type "${entity?.plural ?? entityName}ListFilter". [Suggestion hidden]?`,
				code: RestrictedFieldErrorCode.GRAPHQL_VALIDATION_FAILED,
			};
		}
		case FieldLocation.FILTER:
		case FieldLocation.INPUT:
			return {
				message: `Field "${field.name}" is not defined by type "${entityName}". [Suggestion hidden]?`,
				code: RestrictedFieldErrorCode.BAD_USER_INPUT,
			};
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
