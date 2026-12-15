import { graphweaverMetadata } from '../index.js';
import { addDirectives } from './directives.js';
import { addEntitiesQuery } from './entities.js';
import { addEnums } from './enums.js';
import { addServiceQuery } from './service.js';

export { buildFederationSchema } from './utils.js';

export const enableFederation = ({
	schemaDirectives,
	federationSubgraphName,
}: {
	schemaDirectives?: Record<string, any>;
	federationSubgraphName: string;
}) => {
	graphweaverMetadata.federationSubgraphName = federationSubgraphName;

	addEnums();
	addDirectives();
	addServiceQuery({ schemaDirectives });
	addEntitiesQuery();
};
