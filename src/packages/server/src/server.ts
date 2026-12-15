import { DocumentNode, GraphQLSchema } from 'graphql';
import { ApolloArmor } from '@escape.tech/graphql-armor';
import {
	SchemaBuilder,
	graphweaverMetadata,
	resolveAdminUiMetadata,
	AdminUiMetadata,
	fieldResolver,
	enableFederation,
	buildFederationSchema,
	startTracing,
	isTraceable,
	GraphweaverPlugin,
} from '@exogee/graphweaver';
import { logger, safeErrorLog } from '@exogee/logger';
import { ApolloServer, BaseContext, GraphQLRequest } from '@apollo/server';
import { ApolloServerPluginInlineTrace } from '@apollo/server/plugin/inlineTrace';

import {
	LogErrors,
	LogRequests,
	corsPlugin,
	dedupeGraphQL,
	trustedDocumentBodies,
	trustedDocumentsPlugin,
} from './apollo-plugins/index.js';
import {
	StartServerOptions,
	startServerless,
	startServerlessAzure,
	startStandaloneServer,
} from './integrations/index.js';
import { GraphweaverConfig, mergeConfig } from './config.js';
import { enableTracing } from './trace.js';
import { pluginManager } from './plugin-manager.js';
import { GraphQLResponse } from '@apollo/server';

// Define ExecuteOperationOptions type since it's not exported from the main Apollo Server package
interface ExecuteOperationOptions<TContext extends BaseContext> {
	contextValue?: TContext;
}
import { onRequestWrapper } from './integrations/utils.js';
import { apolloPluginManager } from './apollo-plugins/apollo-plugin-manager.js';

export default class Graphweaver<TContext extends BaseContext> {
	server: ApolloServer<TContext>;
	public schema: GraphQLSchema;
	private graphweaverPlugins: Set<GraphweaverPlugin> = new Set();
	private config: GraphweaverConfig<TContext> = {
		adminMetadata: { enabled: true },
		apolloServerOptions: {
			introspection: process.env.NODE_ENV !== 'production',
		},
		enableFederationTracing: false,
		graphqlDeduplicator: {
			enabled: true,
		},
	};

	constructor(config?: GraphweaverConfig<TContext>) {
		logger.trace(`Graphweaver constructor called`);

		// Assign default config
		this.config = mergeConfig<GraphweaverConfig<TContext>>(this.config, config ?? {});

		startTracing({
			instrumentations: this.config.openTelemetry?.instrumentations ?? [],
			traceProvider: this.config.openTelemetry?.traceProvider,
		});

		// Configure the plugins for Graphweaver and Apollo
		this.graphweaverPlugins = pluginManager.getPlugins();
		const apolloPlugins = this.config.apolloServerOptions?.plugins || [];
		apolloPlugins.push(...apolloPluginManager.getPlugins());

		// @todo The provider apolloPlugins method has been deprecated and the below loop should be removed in the future.
		for (const metadata of graphweaverMetadata.entities()) {
			if (metadata.provider?.apolloPlugins && metadata.provider.apolloPlugins.length > 0) {
				// only push unique plugins
				const eMetadataProviderPlugins = metadata.provider.apolloPlugins.filter(
					(plugin) => !apolloPlugins.includes(plugin)
				);
				apolloPlugins.push(...eMetadataProviderPlugins);
			}
		}

		if (this.config.adminMetadata?.enabled) {
			logger.trace(`Graphweaver adminMetadata is enabled`);
			graphweaverMetadata.addQuery({
				name: '_graphweaver',
				description: 'Query used by the Admin UI to introspect the schema and metadata.',
				getType: () => AdminUiMetadata,
				resolver: resolveAdminUiMetadata(this.config.adminMetadata?.hooks),
				directives: { inaccessible: true },
			});
		}

		// Trusted documents default to on whenever a manifest has been supplied.
		const trustedDocuments = this.config.trustedDocuments;
		const enforceTrustedDocuments = Boolean(
			trustedDocuments?.manifest && (trustedDocuments.enabled ?? true)
		);

		// Order is important here
		const plugins = [
			LogRequests,
			LogErrors,
			corsPlugin(this.config.corsOptions),
			...(enforceTrustedDocuments ? [trustedDocumentsPlugin<TContext>(trustedDocuments!)] : []),
			...apolloPlugins,
			...(this.config.graphqlDeduplicator?.enabled ? [dedupeGraphQL] : []),
		];

		logger.trace(graphweaverMetadata.typeCounts, `Graphweaver buildSchemaSync starting.`);

		try {
			if (this.config.federationSubgraphName) {
				enableFederation({
					federationSubgraphName: this.config.federationSubgraphName,
					schemaDirectives: this.config.schemaDirectives,
				});

				// Caution: With this plugin, any client can request a trace for any operation, potentially revealing sensitive server information.
				// It is recommended to ensure that federated subgraphs are not directly exposed to the public Internet. This feature is disabled by default for security reasons.
				if (this.config.enableFederationTracing) plugins.push(ApolloServerPluginInlineTrace());

				this.schema = buildFederationSchema({ schemaDirectives: this.config.schemaDirectives });
			} else {
				this.schema = SchemaBuilder.build({ schemaDirectives: this.config.schemaDirectives });
			}
		} catch (error) {
			safeErrorLog(logger, error, 'Unable to Start Graphweaver: Failed to build schema.');
			throw error;
		}

		// Wrap this in an if statement to avoid doing the work of the printing if trace logging isn't enabled.
		if (logger.isLevelEnabled('trace')) logger.trace(`Schema: ${SchemaBuilder.print()}`);

		logger.trace(`Graphweaver buildSchemaSync finished.`);
		logger.trace(`Protecting with GraphQL Armor 🛡️`);
		const armor = new ApolloArmor(config?.graphQLArmorOptions);
		const protection = armor.protect();
		this.server = new ApolloServer<TContext>({
			...(this.config.apolloServerOptions as any),
			...protection,

			// Apollo turns automatic persisted queries on by default. Left alone, any client could
			// register an operation of its choosing and then replay it by hash, walking straight
			// around the safelist, so we force it off whenever we're enforcing trusted documents.
			...(enforceTrustedDocuments ? { persistedQueries: false as const } : {}),
			plugins: [...plugins, ...protection.plugins],
			schema: this.schema,
			fieldResolver,
			includeStacktraceInErrorResponses: process.env.IS_OFFLINE === 'true',
		});

		if (isTraceable()) {
			enableTracing(
				this.server,
				enforceTrustedDocuments ? trustedDocumentBodies(trustedDocuments!.manifest) : undefined
			);
		}
	}

	public handler(): AWSLambda.APIGatewayProxyHandler {
		logger.info(`Graphweaver handler called`);

		if (this.config.fastifyOptions) {
			logger.warn(
				"Fastify options have been configured, but we're running in lambda mode, so they will be ignored."
			);
		}

		return startServerless({
			server: this.server,
			graphweaverPlugins: this.graphweaverPlugins as Set<
				GraphweaverPlugin<AWSLambda.APIGatewayProxyResult>
			>,
		});
	}

	public azureHandler(): import('./integrations/azure.js').AzureHttpHandler {
		logger.info(`Graphweaver Azure handler called`);

		if (this.config.fastifyOptions) {
			logger.warn(
				"Fastify options have been configured, but we're running in Azure Functions mode, so they will be ignored."
			);
		}

		return startServerlessAzure({
			server: this.server,
			graphweaverPlugins: this.graphweaverPlugins,
		});
	}

	public async start(options: StartServerOptions) {
		logger.info(`Graphweaver start called`);

		await startStandaloneServer(
			options,
			this.config,
			this.server,
			this.graphweaverPlugins as Set<GraphweaverPlugin<void>>
		);
	}

	// This method is used for testing and wraps the Apollo executeOperation inside our request plugins
	public async executeOperation<TData = Record<string, unknown>>(
		request: Omit<GraphQLRequest<any>, 'query'> & {
			query?: string | DocumentNode;
		},
		options: ExecuteOperationOptions<TContext> = {}
	): Promise<GraphQLResponse<TData>> {
		const plugins = this.graphweaverPlugins as Set<GraphweaverPlugin<GraphQLResponse<any>>>;
		return onRequestWrapper<GraphQLResponse<any>>(plugins, async () => {
			return this.server.executeOperation(request, options);
		});
	}
}
