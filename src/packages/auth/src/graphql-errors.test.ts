import { GraphQLError } from 'graphql';
import { describe, expect, test } from 'vitest';

import { ChallengeError, ErrorCodes, RestrictedFieldError, FieldLocation } from './errors.js';
import { AuthenticationError, ForbiddenError, ValidationError } from './graphql-errors.js';
import { AuthenticationMethod } from './types.js';

describe('auth errors', () => {
	test.each([
		[new AuthenticationError('Bad login'), 'AuthenticationError', 'UNAUTHENTICATED'],
		[new ForbiddenError('No access'), 'ForbiddenError', 'FORBIDDEN'],
		[new ValidationError('Bad input'), 'ValidationError', 'GRAPHQL_VALIDATION_FAILED'],
	])('%s keeps its name and code, and can be logged', (error, name, code) => {
		expect(error).toBeInstanceOf(GraphQLError);
		expect(error.name).toBe(name);
		expect(error.extensions.code).toBe(code);
		expect(String(error)).toBe(error.message);
		expect(JSON.parse(JSON.stringify(error))).toEqual({
			message: error.message,
			extensions: { code },
		});
	});

	test('a challenge carries its providers and code', () => {
		const error = new ChallengeError('Step up', { providers: [AuthenticationMethod.PASSWORD] });
		expect(error.name).toBe('ChallengeError');
		expect(error.extensions).toEqual({
			code: ErrorCodes.CHALLENGE,
			providers: [AuthenticationMethod.PASSWORD],
		});
	});

	test('a restricted field reads as an unknown field', () => {
		const error = new RestrictedFieldError('Album', {
			name: 'price',
			location: FieldLocation.INPUT,
		});
		expect(error.message).toBe(
			'Expected value of type "Album" not to include unknown field "price".'
		);
		expect(error.extensions).toEqual({ code: 'BAD_USER_INPUT', isRestrictedFieldError: true });
	});
});
