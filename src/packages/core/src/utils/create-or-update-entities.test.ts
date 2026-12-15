import { afterEach, describe, expect, test } from 'vitest';

import { HookManager, HookRegister, hookManagerMap } from '../hook-manager.js';
import { CreateOrUpdateHookParams } from '../types.js';
import { runWritableBeforeHooks } from './create-or-update-entities.js';

type Thing = { id?: string; name?: string };

const ENTITY = 'RunWritableBeforeHooksTestThing';

const paramsFor = (items: Partial<Thing>[]): CreateOrUpdateHookParams<Thing> => ({
	args: { items },
	context: {},
	transactional: false,
});

describe('runWritableBeforeHooks', () => {
	afterEach(() => {
		hookManagerMap.delete(ENTITY);
	});

	test('returns what the hooks returned, so a hook can change the input', async () => {
		const hookManager = new HookManager<Thing>();
		hookManager.registerHook<CreateOrUpdateHookParams<Thing>>(
			HookRegister.BEFORE_CREATE,
			async (params) => ({
				...params,
				args: {
					items: params.args.items.map((item) => ({ ...item, name: item.name?.toLowerCase() })),
				},
			})
		);
		hookManagerMap.set(ENTITY, hookManager);

		const result = await runWritableBeforeHooks<Thing>(
			HookRegister.BEFORE_CREATE,
			paramsFor([{ name: 'MiXeD' }]),
			ENTITY
		);

		expect(result.args.items).toEqual([{ name: 'mixed' }]);
	});

	test('returns the params unchanged when the entity has no hooks', async () => {
		const params = paramsFor([{ name: 'MiXeD' }]);

		const result = await runWritableBeforeHooks<Thing>(HookRegister.BEFORE_UPDATE, params, ENTITY);

		expect(result).toBe(params);
	});

	test('throws when a hook leaves no items', async () => {
		const hookManager = new HookManager<Thing>();
		hookManager.registerHook<CreateOrUpdateHookParams<Thing>>(
			HookRegister.BEFORE_UPDATE,
			async (params) => ({ ...params, args: undefined as never })
		);
		hookManagerMap.set(ENTITY, hookManager);

		await expect(
			runWritableBeforeHooks<Thing>(HookRegister.BEFORE_UPDATE, paramsFor([{ id: '1' }]), ENTITY)
		).rejects.toThrow('No data specified cannot continue.');
	});
});
