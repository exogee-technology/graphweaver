import {
	AdminUiEntityMetadata,
	AdminUiMetadata,
	GraphweaverPluginNextFunction,
	GraphweaverRequestEvent,
	hookManagerMap,
	HookRegister,
	ReadHookParams,
} from '@exogee/graphweaver';
import { logger } from '@exogee/logger';
import { pluginManager, apolloPluginManager } from '@exogee/graphweaver-server';

import { getRolesFromAuthorizationContext, RequestContext } from '../../authorization-context.js';
import { authApolloPlugin } from '../apollo/index.js';
import { getImplicitAllow } from '../../implicit-authorization.js';
import { ApplyAccessControlList } from '../../decorators/apply-access-control-list.js';
import { AclMap, buildFieldAccessControlEntryForUser } from '../../helper-functions.js';
import { AccessType, AuthorizationContext, BASE_ROLE_EVERYONE } from '../../types.js';
import { getACL } from '../../auth-utils.js';

export class BaseAuthMethod {
	constructor() {
		this.addRequestContext();
		this.addApolloPlugin();
		void this.ensureAdminUIMetadataIsAuthenticated();
		void this.filterAdminUIMetadataColumns();
	}

	private addRequestContext = () => {
		const connectionPlugin = {
			name: 'AuthRequestContextPlugin',
			event: GraphweaverRequestEvent.OnRequest,
			next: (_: GraphweaverRequestEvent, _next: GraphweaverPluginNextFunction) => {
				logger.trace(`Graphweaver OnRequest AuthRequestContextPlugin plugin called`);

				return RequestContext.create(_next);
			},
		};
		pluginManager.addPlugin(connectionPlugin);
	};

	private addApolloPlugin = () => {
		apolloPluginManager.addPlugin('AuthApolloPlugin', authApolloPlugin());
	};

	private ensureAdminUIMetadataIsAuthenticated = async () => {
		// Ensure that accessing the admin ui metadata requires the user to be logged in
		// This will then redirect the user if not logged in
		// This is the default and can be overridden by the user first if needed
		if (!AclMap.has('AdminUiMetadata') && !getImplicitAllow()) {
			logger.trace('Adding AdminUiMetadata ACL');
			ApplyAccessControlList({
				Everyone: {
					all: (context) => !!context.token,
				},
			})(AdminUiMetadata);
		} else {
			logger.trace('AdminUiMetadata ACL already exists');
		}
	};

	private filterAdminUIMetadataColumns = async () => {
		const afterRead = async (
			params: ReadHookParams<AdminUiEntityMetadata, AuthorizationContext>
		) => {
			const entities = params.entities ?? [];
			const roles = [...getRolesFromAuthorizationContext(), BASE_ROLE_EVERYONE];

			for (const entity of entities) {
				if (!entity) continue;

				const acl = getACL(entity.name);
				const result = buildFieldAccessControlEntryForUser(acl, roles, params.context);

				const fields = result[AccessType.Read];
				if (fields) {
					const filteredFields = entity.fields?.filter((field) => !fields.has(field.name));
					entity.fields = filteredFields;
				}
			}

			return {
				...params,
				entities,
			};
		};

		const hookManager = hookManagerMap.get('AdminUiMetadata');
		hookManager?.registerHook<ReadHookParams<AdminUiEntityMetadata, AuthorizationContext>>(
			HookRegister.AFTER_READ,
			afterRead
		);
	};
}
