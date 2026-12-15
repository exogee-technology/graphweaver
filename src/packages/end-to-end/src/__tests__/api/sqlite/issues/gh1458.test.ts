import { after, before, beforeEach, describe, test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'assert';
import Graphweaver from '@exogee/graphweaver-server';
import { Collection, Ref } from '@mikro-orm/core';
import {
	Entity as DataEntity,
	ManyToOne,
	OneToMany,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import {
	Field,
	ID,
	Entity,
	RelationshipField,
	graphweaverMetadata,
	fromBackendEntity,
} from '@exogee/graphweaver';
import { ConnectionManager, MikroBackendProvider } from '@exogee/graphweaver-mikroorm';
import { EntityManager, SqliteDriver } from '@mikro-orm/sqlite';

@DataEntity({ tableName: 'task' })
class OrmTask {
	@PrimaryKey({ type: 'string' })
	id!: string;

	@ManyToOne({ entity: () => OrmUser, ref: true, nullable: true })
	user?: Ref<OrmUser>;

	@Property({ type: 'text', nullable: true })
	description?: string;
}

@DataEntity({ tableName: 'user' })
class OrmUser {
	@PrimaryKey({ type: 'string' })
	id!: string;

	@Property({ type: 'string' })
	username!: string;

	@OneToMany({ entity: () => OrmTask, mappedBy: 'user' })
	tasks = new Collection<OrmTask>(this);
}

const connection = {
	connectionManagerId: 'gh1458',
	mikroOrmConfig: {
		entities: [OrmTask, OrmUser],
		driver: SqliteDriver,
		dbName: ':memory:',
	},
};

@Entity<Task>('Task', {
	provider: new MikroBackendProvider(OrmTask, connection),
})
class Task {
	@Field(() => ID, { primaryKeyField: true })
	id!: string;

	@RelationshipField<OrmTask>(() => User, { id: (entity) => entity.user?.id, nullable: true })
	user?: User;

	@Field(() => String, { nullable: true })
	description?: string;
}

@Entity<User>('User', {
	provider: new MikroBackendProvider(OrmUser, connection),
})
class User {
	@Field(() => ID, { primaryKeyField: true })
	id!: string;

	@Field(() => String)
	username!: string;

	@RelationshipField<Task>(() => [Task], { relatedField: 'user' })
	tasks!: Task[];
}

let em: EntityManager | undefined = undefined;

// These custom operations deliberately return raw ORM entities, without calling fromBackendEntity.
const loadOrmTasks = () => {
	assert(em !== undefined);
	return em.fork().find(OrmTask, {}, { orderBy: { id: 'asc' } });
};

graphweaverMetadata.addMutation({
	name: 'gh1458TasksMutation',
	getType: () => [Task],
	resolver: loadOrmTasks,
});

graphweaverMetadata.addQuery({
	name: 'gh1458TasksQuery',
	getType: () => [Task],
	resolver: loadOrmTasks,
});

graphweaverMetadata.addQuery({
	name: 'gh1458TaskQuery',
	getType: () => Task,
	resolver: async () => {
		assert(em !== undefined);
		return em.fork().findOneOrFail(OrmTask, { id: '1' });
	},
});

// Returning entities that were already converted should keep working.
graphweaverMetadata.addQuery({
	name: 'gh1458ConvertedTasksQuery',
	getType: () => [Task],
	resolver: async () => (await loadOrmTasks()).map((task) => fromBackendEntity(Task, task)),
});

const graphweaver = new Graphweaver();

before(async () => {
	const connectionResult = await ConnectionManager.connect('gh1458', connection);
	em = connectionResult?.em as EntityManager | undefined;
	assert(em !== undefined);
	await em.getConnection().execute('CREATE TABLE user (id TEXT PRIMARY KEY, username TEXT)');
	await em
		.getConnection()
		.execute('CREATE TABLE task (id TEXT PRIMARY KEY, description TEXT, user_id TEXT)');
});

after(async () => {
	assert(em !== undefined);
	await em.getConnection().execute('DROP TABLE task');
	await em.getConnection().execute('DROP TABLE user');
	await em.getConnection().close();
});

beforeEach(async () => {
	assert(em !== undefined);
	await em.getConnection().execute('DELETE FROM task');
	await em.getConnection().execute('DELETE FROM user');
	await em.getConnection().execute(`INSERT INTO user (id, username) VALUES ('1', 'alice')`);
	await em
		.getConnection()
		.execute(
			`INSERT INTO task (id, description, user_id) VALUES ('1', 'First', '1'), ('2', 'Second', NULL)`
		);
});

const expectedTasks = [
	{ id: '1', description: 'First', user: { id: '1', username: 'alice', tasks: [{ id: '1' }] } },
	{ id: '2', description: 'Second', user: null },
];

describe('GH-1458 - Nested entities from custom operation results', () => {
	test('should resolve nested entities from a custom mutation returning a list of data entities', async () => {
		const response = await graphweaver.executeOperation<{ gh1458TasksMutation: unknown }>({
			query: gql`
				mutation {
					gh1458TasksMutation {
						id
						description
						user {
							id
							username
							tasks {
								id
							}
						}
					}
				}
			`,
		});

		assert(response.body.kind === 'single');
		expect(response.body.singleResult.errors).toBeUndefined();
		expect(response.body.singleResult.data?.gh1458TasksMutation).toEqual(expectedTasks);
	});

	test('should resolve nested entities from a custom query returning a list of data entities', async () => {
		const response = await graphweaver.executeOperation<{ gh1458TasksQuery: unknown }>({
			query: gql`
				query {
					gh1458TasksQuery {
						id
						description
						user {
							id
							username
							tasks {
								id
							}
						}
					}
				}
			`,
		});

		assert(response.body.kind === 'single');
		expect(response.body.singleResult.errors).toBeUndefined();
		expect(response.body.singleResult.data?.gh1458TasksQuery).toEqual(expectedTasks);
	});

	test('should resolve nested entities from a custom query returning a single data entity', async () => {
		const response = await graphweaver.executeOperation<{ gh1458TaskQuery: unknown }>({
			query: gql`
				query {
					gh1458TaskQuery {
						id
						description
						user {
							id
							username
							tasks {
								id
							}
						}
					}
				}
			`,
		});

		assert(response.body.kind === 'single');
		expect(response.body.singleResult.errors).toBeUndefined();
		expect(response.body.singleResult.data?.gh1458TaskQuery).toEqual(expectedTasks[0]);
	});

	test('should still resolve nested entities when the custom query converts results itself', async () => {
		const response = await graphweaver.executeOperation<{ gh1458ConvertedTasksQuery: unknown }>({
			query: gql`
				query {
					gh1458ConvertedTasksQuery {
						id
						description
						user {
							id
							username
							tasks {
								id
							}
						}
					}
				}
			`,
		});

		assert(response.body.kind === 'single');
		expect(response.body.singleResult.errors).toBeUndefined();
		expect(response.body.singleResult.data?.gh1458ConvertedTasksQuery).toEqual(expectedTasks);
	});
});
