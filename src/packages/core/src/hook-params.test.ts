import { afterEach, describe, expect, test } from 'vitest';

import { Entity } from './decorators/entity.js';
import { HookRegister, hookManagerMap } from './hook-manager.js';
import { HookRegistration } from './metadata.js';
import { CreateOrUpdateHookParams, ReadHookParams } from './types.js';

// These tests are mostly about types: `tsc` checks the @ts-expect-error lines.

type AppContext = { user?: { id: string } };

class User {
	id!: string;
	name!: string;
}

class Task {
	id!: string;
	title!: string;
	dueAt!: Date;
	createdBy!: User;
	watchers!: User[];
}

const ENTITY = 'HookParamsTestTask';

describe('Entity hook params', () => {
	afterEach(() => {
		hookManagerMap.delete(ENTITY);
	});

	test('a hook can read a typed context and set a relationship by reference', async () => {
		const setCreatedBy = (params: CreateOrUpdateHookParams<Task, AppContext>) => {
			const userId = params.context.user?.id;
			if (userId) params.args.items.forEach((item) => (item.createdBy = { id: userId }));
			return params;
		};

		Entity<Task>(ENTITY, { hooks: { [HookRegister.BEFORE_CREATE]: [setCreatedBy] } })(Task);

		const result = await hookManagerMap
			.get(ENTITY)!
			.runHooks<CreateOrUpdateHookParams<Task, AppContext>>(HookRegister.BEFORE_CREATE, {
				args: { items: [{ title: 'Write tests' }] },
				context: { user: { id: '5' } },
				transactional: false,
			});

		expect(result.args.items).toEqual([{ title: 'Write tests', createdBy: { id: '5' } }]);
	});

	test('a hook can return just the params it changed', async () => {
		Entity<Task>(ENTITY, {
			hooks: {
				[HookRegister.BEFORE_CREATE]: [async () => ({ args: { items: [{ title: 'Replaced' }] } })],
			},
		})(Task);

		const result = await hookManagerMap
			.get(ENTITY)!
			.runHooks<CreateOrUpdateHookParams<Task>>(HookRegister.BEFORE_CREATE, {
				args: { items: [{ title: 'Original' }] },
				context: {},
				transactional: false,
			});

		expect(result.args.items).toEqual([{ title: 'Replaced' }]);
		expect(result.transactional).toBe(false);
	});

	test('items are still type checked', () => {
		const check = (params: CreateOrUpdateHookParams<Task>) => {
			const item = params.args.items[0];
			item.createdBy = { id: '1', name: 'Someone' };
			item.watchers = [{ id: '1' }];
			item.dueAt = new Date();
			// @ts-expect-error wrong type for a field
			item.title = 5;
			// @ts-expect-error wrong type for a related entity's field
			item.createdBy = { id: 5 };
			// @ts-expect-error a field the related entity doesn't have
			item.createdBy = { nope: 'x' };
			// @ts-expect-error dates aren't made partial
			item.dueAt = {};
		};
		expect(check).toBeDefined();
	});

	test('hook registrations are type checked', () => {
		const hooks: HookRegistration<Task> = {
			[HookRegister.BEFORE_READ]: [(params: ReadHookParams<Task, { user: User }>) => params],
			[HookRegister.BEFORE_CREATE]: [
				// @ts-expect-error a hook must return its params, or part of them
				() => ({ args: 'nope' }),
			],
			// @ts-expect-error read params for an update hook
			[HookRegister.AFTER_UPDATE]: [(params: ReadHookParams<Task>) => params],
		};
		expect(hooks).toBeDefined();
	});
});
