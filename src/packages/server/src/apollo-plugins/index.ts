export { LogErrors } from './log-errors.js';
export { LogRequests } from './log-requests.js';
export { corsPlugin } from './cors.js';
export { dedupeGraphQL } from './graphql-deduplicator.js';
export {
	trustedDocumentBodies,
	trustedDocumentsPlugin,
	TRUSTED_DOCUMENT_REJECTED,
} from './trusted-documents.js';

export type { CorsPluginOptions } from './cors.js';
