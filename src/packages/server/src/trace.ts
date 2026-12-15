import { ApolloServer, BaseContext } from '@apollo/server';
import {
	setDisableTracingForRequest,
	setEnableTracingForRequest,
	trace,
} from '@exogee/graphweaver';
import { logger } from '@exogee/logger';
import { OperationDefinitionNode, parse } from 'graphql';

import { documentIdFromExtensions } from './apollo-plugins/trusted-documents.js';

/**
 * @param trustedDocumentBodies When trusted documents are on, the body of each document by id. A
 * client sending a trusted document sends only its id, so without these the span would have no
 * name and the trace viewer nothing to show.
 */
export const enableTracing = <TContext extends BaseContext>(
	server: ApolloServer<TContext>,
	trustedDocumentBodies?: Map<string, string>
) => {
	// Wrap the executeHTTPGraphQLRequest method with a trace span
	// This will allow us to trace the entire request from start to finish
	const executeHTTPGraphQLRequest = server.executeHTTPGraphQLRequest.bind(server);
	server.executeHTTPGraphQLRequest = trace((request, trace) => {
		const body = request.httpGraphQLRequest.body as
			{ operationName?: string; query?: string; extensions?: unknown } | undefined;
		const operationName = body?.operationName ?? 'Graphweaver Request';

		const documentId = documentIdFromExtensions(body?.extensions);
		const query = body?.query ?? (documentId ? trustedDocumentBodies?.get(documentId) : undefined);

		// This gets called as a GET when first visiting the playground. In that case there's no query, and if we try to parse it, it will throw an error
		if (query) {
			const gql = parse(query);
			const type = (gql.definitions[0] as OperationDefinitionNode)?.operation ?? '';

			trace?.span.updateName(operationName);
			trace?.span.setAttributes({
				'X-Amzn-RequestId': request.httpGraphQLRequest.headers.get('x-amzn-requestid'),
				'X-Amzn-Trace-Id': request.httpGraphQLRequest.headers.get('x-amzn-trace-id'),
				// The request as the client sent it, with the operation filled in if it only sent a
				// trusted document's id.
				body: JSON.stringify({ ...body, query }),
				method: request.httpGraphQLRequest.method,
				type,
			});
		} else {
			logger.trace('enableTracing - No query found in request body');
		}

		const suppressTracing = request.httpGraphQLRequest.headers.get(
			'x-graphweaver-suppress-tracing'
		);

		if (suppressTracing === 'true') {
			return setDisableTracingForRequest(() => {
				return executeHTTPGraphQLRequest.bind(server)(request);
			});
		} else {
			return setEnableTracingForRequest(() => {
				return executeHTTPGraphQLRequest.bind(server)(request);
			});
		}
	});
};
