export { LogErrors } from './log-errors';
export { LogRequests } from './log-requests';
export { corsPlugin } from './cors';
export { dedupeGraphQL } from './graphql-deduplicator';
export {
	trustedDocumentBodies,
	trustedDocumentsPlugin,
	TRUSTED_DOCUMENT_REJECTED,
} from './trusted-documents';

export type { CorsPluginOptions } from './cors';
