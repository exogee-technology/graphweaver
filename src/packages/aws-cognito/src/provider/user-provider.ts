import { getOneUser, getManyUsers, mapId, createUser, toggleUserStatus } from '../util.js';

import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { CognitoUser, CognitoUserBackendEntity, cognitoUserFields } from '../entities/index.js';
import { createProvider } from './base-provider.js';
import { matchesFilter, requiredId } from './filter.js';
import { graphweaverMetadata } from '@exogee/graphweaver';

type Context = {
	client: CognitoIdentityProviderClient;
	UserPoolId: string;
};
type DataEntity = CognitoUserBackendEntity;

export interface CreateAwsCognitoUserResolverOptions {
	region: string;
	userPoolId: string;
	endpoint?: string;
}

const findOneUser = async (
	client: CognitoIdentityProviderClient,
	UserPoolId: string,
	Username: string
) => {
	try {
		const user = await getOneUser(client, UserPoolId, Username);
		return user ? [user] : [];
	} catch (error) {
		if ((error as Error)?.name === 'UserNotFoundException') return [];
		throw error;
	}
};

export const createAwsCognitoUserProvider = ({
	region,
	userPoolId,
	endpoint,
}: CreateAwsCognitoUserResolverOptions) => {
	const provider = createProvider<Context, DataEntity>({
		backendId: 'AWS',
		init: async () => {
			const client = new CognitoIdentityProviderClient({
				region,
				...(endpoint ? { endpoint } : {}),
			});

			return {
				client,
				UserPoolId: userPoolId,
			};
		},
		read: async ({ client, UserPoolId }, filter) => {
			// When the filter can only match one user, fetch just that user rather than the whole pool.
			const id = requiredId(filter);
			const users =
				id === undefined
					? await getManyUsers(client, UserPoolId)
					: await findOneUser(client, UserPoolId, id);

			// The rest of the filter, including any access control filter, still has to match.
			return users.map(mapId).filter((user: any) => matchesFilter(cognitoUserFields(user), filter));
		},
		create: async ({ client, UserPoolId }, entity) => {
			const result = await createUser(client, UserPoolId, entity);
			return mapId(result.User);
		},
		update: async ({ client, UserPoolId }, entityId: string, entityWithChanges) => {
			const existingUser = await getOneUser(client, UserPoolId, entityId);

			// If the enabled status has changed, toggle it
			const enabled = entityWithChanges.dataEntity?.enabled;
			if (enabled !== undefined && existingUser.Enabled !== enabled) {
				await toggleUserStatus(client, UserPoolId, entityId, enabled);
			}

			return mapId(await getOneUser(client, UserPoolId, entityId));
		},
	});

	// Attach the entity to this provider
	graphweaverMetadata.collectProviderInformationForEntity<CognitoUser, DataEntity>({
		provider: provider,
		target: CognitoUser,
	});

	return {
		entity: CognitoUser,
		provider,
	};
};
