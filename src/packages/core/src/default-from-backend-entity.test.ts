import { describe, expect, it, vi } from 'vitest';

import { BackendProvider, EntityMetadata } from './index.js';
import {
	dataEntityForGraphQLEntity,
	fromBackendEntity,
	fromBackendEntityIfNeeded,
} from './default-from-backend-entity.js';

class OrmTask {
	id!: string;
	description!: string;
	user?: { id: string };
}

class Task {
	id!: string;
	description!: string;
}

const entityMetadataFor = <G>(
	target: new (...args: any[]) => G,
	entityType?: new () => unknown
): EntityMetadata<G, any> => ({
	type: 'entity',
	name: target.name,
	plural: `${target.name}s`,
	target,
	provider: { backendId: 'test', entityType } as BackendProvider<any>,
	fields: {
		id: { name: 'id', target, getType: () => String },
		description: { name: 'description', target, getType: () => String },
	},
});

const ormTask = () =>
	Object.assign(new OrmTask(), { id: '1', description: 'First', user: { id: '2' } });

describe('fromBackendEntity', () => {
	it('keeps the original data entity when called on an entity that has already been converted', () => {
		const metadata = entityMetadataFor(Task, OrmTask);
		const dataEntity = ormTask();

		const once = fromBackendEntity(metadata, dataEntity);
		const twice = fromBackendEntity(metadata, once);

		expect(twice).toBe(once);
		expect(twice).toBeInstanceOf(Task);
		expect(dataEntityForGraphQLEntity(twice as any)).toBe(dataEntity);
	});

	it('does not run a custom transform again on an entity that has already been converted', () => {
		const transform = vi.fn((dataEntity: OrmTask) =>
			Object.assign(new TransformedTask(), { id: dataEntity.id, description: 'transformed' })
		);
		class TransformedTask {
			id!: string;
			description!: string;
			static fromBackendEntity = transform;
		}
		const metadata = entityMetadataFor(TransformedTask, OrmTask);
		const dataEntity = ormTask();

		const once = fromBackendEntity(metadata, dataEntity);
		const twice = fromBackendEntity(metadata, once);

		expect(transform).toHaveBeenCalledTimes(1);
		expect(twice).toBe(once);
		expect(dataEntityForGraphQLEntity(twice as any)).toBe(dataEntity);
	});
});

describe('fromBackendEntityIfNeeded', () => {
	it('converts a data entity that has not been converted', () => {
		const metadata = entityMetadataFor(Task, OrmTask);
		const dataEntity = ormTask();

		const entity = fromBackendEntityIfNeeded(metadata, dataEntity);

		expect(entity).toBeInstanceOf(Task);
		expect(entity).toMatchObject({ id: '1', description: 'First' });
		expect(dataEntityForGraphQLEntity(entity as any)).toBe(dataEntity);
	});

	it('leaves an entity that has already been converted alone', () => {
		const metadata = entityMetadataFor(Task, OrmTask);
		const dataEntity = ormTask();
		const converted = fromBackendEntity(metadata, dataEntity);

		expect(fromBackendEntityIfNeeded(metadata, converted)).toBe(converted);
		expect(dataEntityForGraphQLEntity(converted as any)).toBe(dataEntity);
	});

	it('treats an unconverted instance of the GraphQL entity class as its own data entity', () => {
		const metadata = entityMetadataFor(Task, OrmTask);
		const task = Object.assign(new Task(), { id: '1', description: 'First' });

		expect(fromBackendEntityIfNeeded(metadata, task)).toBe(task);
		expect(dataEntityForGraphQLEntity(task as any)).toBe(task);
	});

	it('passes null and undefined through', () => {
		const metadata = entityMetadataFor(Task, OrmTask);

		expect(fromBackendEntityIfNeeded(metadata, null)).toBeNull();
		expect(fromBackendEntityIfNeeded(metadata, undefined)).toBeUndefined();
	});
});
