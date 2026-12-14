process.env.PASSWORD_AUTH_REDIRECT_URI = '*';

import { before, describe, test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'assert';
import Graphweaver from '@exogee/graphweaver-server';
import { Field, ID, Entity, graphweaverMetadata } from '@exogee/graphweaver';
import {
	AccessControlList,
	ApplyAccessControlList,
	AuthorizationContext,
	UserProfile,
	ApiKeyEntity,
	ApiKey,
	setAddUserToContext,
} from '@exogee/graphweaver-auth';
import { MikroBackendProvider, ConnectionManager } from '@exogee/graphweaver-mikroorm';
import { SqliteDriver } from '@mikro-orm/sqlite';
import { BigIntType, EnumArrayType } from '@mikro-orm/core';
import { Enum, Entity as OrmEntity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';

enum Roles {
	LIGHT_SIDE = 'LIGHT_SIDE',
	DARK_SIDE = 'DARK_SIDE',
}

graphweaverMetadata.collectEnumInformation({
	name: 'Roles',
	target: Roles,
});

// Create Entity
@OrmEntity({ tableName: 'api_key' })
class OrmApiKey implements ApiKeyEntity<Roles> {
	@PrimaryKey({ type: new BigIntType('string') })
	id!: string;

	@Property({ type: String, fieldName: 'api_key' })
	key!: string;

	@Property({ type: String })
	secret!: string;

	@Property({ type: Boolean })
	revoked!: boolean;

	@Enum({ type: EnumArrayType, items: () => Roles, array: true, default: [] })
	roles!: Roles[];
}

@OrmEntity()
export class OrmTask {
	@PrimaryKey({ type: new BigIntType('string') })
	id!: string;

	@Property({ type: String })
	description!: string;
}

// Create Data Provider
const connection = {
	connectionManagerId: 'InMemory',
	mikroOrmConfig: {
		entities: [OrmApiKey, OrmTask],
		dbName: ':memory:',
		driver: SqliteDriver,
	},
};

const acl: AccessControlList<Task, AuthorizationContext> = {
	LIGHT_SIDE: {
		// Users can only read tags
		read: true,
	},
	DARK_SIDE: {
		// Dark side user role can perform operations on any tag
		all: true,
	},
};
@ApplyAccessControlList(acl)
@Entity('Task', {
	provider: new MikroBackendProvider(OrmTask, connection),
})
export class Task {
	@Field(() => ID)
	id!: number;

	@Field(() => String)
	description!: string;
}

const apiKeyDataProvider = new MikroBackendProvider(OrmApiKey, connection);

new ApiKey<Roles>({
	provider: apiKeyDataProvider,
	acl: undefined,
	roles: Roles,
});

setAddUserToContext(async () => ({}) as UserProfile<any>);

const graphweaver = new Graphweaver();

describe('Role Assignment for API Key Authentication', () => {
	before(async () => {
		await ConnectionManager.connect('InMemory', connection);
		const database = ConnectionManager.database('InMemory');
		await database?.orm.schema.create();

		// Standard working test API Key
		const testLightSideApiKey = database?.em.create(OrmApiKey, {
			key: 'test_lightside',
			secret:
				'$argon2id$v=19$m=65536,t=3,p=4$VCKXMZROC0Bg0Flbi9Khsg$NCOmYbM/wkuwUqB82JoOr0KzCyYsPd2WRGjy3cik0mk',
			revoked: false,
			roles: [Roles.LIGHT_SIDE],
		});
		if (testLightSideApiKey) void database?.em.persist(testLightSideApiKey).flush();

		const testDarkSideApiKey = database?.em.create(OrmApiKey, {
			key: 'test_darkside',
			secret:
				'$argon2id$v=19$m=65536,t=3,p=4$VCKXMZROC0Bg0Flbi9Khsg$NCOmYbM/wkuwUqB82JoOr0KzCyYsPd2WRGjy3cik0mk',
			revoked: false,
			roles: [Roles.DARK_SIDE],
		});
		if (testDarkSideApiKey) void database?.em.persist(testDarkSideApiKey).flush();
	});

	test('should create task successfully when dark side has all permissions.', async () => {
		const base64EncodedCredentials = Buffer.from('test_darkside:test').toString('base64');

		const response = await graphweaver.executeOperation({
			http: { headers: new Headers({ ['x-api-key']: base64EncodedCredentials }) } as any,
			query: gql`
				mutation createEntity($input: TaskInsertInput!) {
					createTask(input: $input) {
						id
						description
						__typename
					}
				}
			`,
			variables: { input: { description: 'create dark side entity' } },
		});

		assert(response.body.kind === 'single');

		expect(response.body.singleResult.data?.createTask).toBeDefined();
		expect(response.body.singleResult.errors).toBeUndefined();
	});

	test('should return forbidden error when light side only has read permissions.', async () => {
		const base64EncodedCredentials = Buffer.from('test_lightside:test').toString('base64');

		const response = await graphweaver.executeOperation({
			http: { headers: new Headers({ ['x-api-key']: base64EncodedCredentials }) } as any,
			query: gql`
				mutation createEntity($input: TaskInsertInput!) {
					createTask(input: $input) {
						id
						description
						__typename
					}
				}
			`,
			variables: { input: { description: 'create light side entity' } },
		});

		assert(response.body.kind === 'single');

		expect(response.body.singleResult.errors).toBeDefined();
		expect(response.body.singleResult.errors?.[0]?.message).toBe('Forbidden');
	});
});
