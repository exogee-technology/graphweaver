import { GraphQLError, GraphQLErrorExtensions } from 'graphql';

// These errors used to come from apollo-server-errors, which can't log or serialise an error
// under graphql 17. They keep that package's names, constructor arguments and extensions.code,
// and are now GraphQLErrors.

export class ApolloError extends GraphQLError {
	constructor(message: string, code?: string, extensions?: GraphQLErrorExtensions) {
		super(message, { extensions: { ...extensions, code } });
		this.name = 'ApolloError';
	}
}

export class AuthenticationError extends ApolloError {
	constructor(message: string, extensions?: GraphQLErrorExtensions) {
		super(message, 'UNAUTHENTICATED', extensions);
		this.name = 'AuthenticationError';
	}
}

export class ForbiddenError extends ApolloError {
	constructor(message: string, extensions?: GraphQLErrorExtensions) {
		super(message, 'FORBIDDEN', extensions);
		this.name = 'ForbiddenError';
	}
}

export class ValidationError extends ApolloError {
	constructor(message: string) {
		super(message, 'GRAPHQL_VALIDATION_FAILED');
		this.name = 'ValidationError';
	}
}
