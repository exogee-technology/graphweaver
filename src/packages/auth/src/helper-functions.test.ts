import { describe, it, expect } from 'vitest';
import {
	accessFilterHasUnsetValues,
	buildAccessControlEntryForUser,
	buildFieldAccessControlEntryForUser,
	getAdministratorRoleName,
} from './helper-functions.js';
import {
	AccessControlList,
	AccessType,
	AuthorizationContext,
	BASE_ROLE_EVERYONE,
} from './types.js';

describe('buildAccessControlEntryForUser', () => {
	it('should return a simple read consolidated acl', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			user: {
				read: true,
			},
		};

		const result = buildAccessControlEntryForUser(acl, ['user']);
		expect(result).toEqual({
			Read: true,
		});
	});

	it('should return a create update and delete when setting write', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			user: {
				write: true,
			},
		};

		const result = buildAccessControlEntryForUser(acl, ['user']);
		expect(result).toEqual({
			Create: true,
			Update: true,
			Delete: true,
		});
	});

	it('should return a create, read, update and delete when setting all', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			user: {
				all: true,
			},
		};

		const result = buildAccessControlEntryForUser(acl, ['user']);
		expect(result).toEqual({
			Read: true,
			Create: true,
			Update: true,
			Delete: true,
		});
	});

	it('should return a create, read, update and delete when setting all with rowFilter', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			user: {
				all: { rowFilter: true },
			},
		};

		const result = buildAccessControlEntryForUser(acl, ['user']);
		expect(result).toEqual({
			Read: true,
			Create: true,
			Update: true,
			Delete: true,
		});
	});

	it('should handle multiple roles with overlapping permissions', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			role1: { read: true },
			role2: { create: true, update: true },
		};

		const result = buildAccessControlEntryForUser(acl, ['role1', 'role2']);
		expect(result).toEqual({
			[AccessType.Read]: true,
			[AccessType.Create]: true,
			[AccessType.Update]: true,
		});
	});

	it('should prioritize "true" over row filter for conflicting permissions', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			role1: { read: true },
			role2: { read: () => ({ id: 1 }) },
		};

		const result = buildAccessControlEntryForUser(acl, ['role1', 'role2']);
		expect(result).toEqual({ [AccessType.Read]: true });
	});

	it('should prioritize "true" over row filter for conflicting permissions regardless of role order', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			role1: { read: () => ({ id: 1 }) },
			role2: { read: true },
		};

		const result = buildAccessControlEntryForUser(acl, ['role1', 'role2']);
		expect(result).toEqual({ [AccessType.Read]: true });
	});

	it('should correctly handle the "write" and "all" shorthand operations', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			role1: { write: () => ({ id: 1 }) },
			role2: { all: true },
		};

		const result = buildAccessControlEntryForUser(acl, ['role1', 'role2']);
		expect(result).toEqual({
			[AccessType.Read]: true,
			[AccessType.Create]: true,
			[AccessType.Update]: true,
			[AccessType.Delete]: true,
		});
	});

	it('should correctly handle the "write" and "allSome" shorthand operations', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			role1: { write: () => ({ id: 1 }) },
			role2: { all: { rowFilter: true } },
		};

		const result = buildAccessControlEntryForUser(acl, ['role1', 'role2']);
		expect(result).toEqual({
			[AccessType.Read]: true,
			[AccessType.Create]: true,
			[AccessType.Update]: true,
			[AccessType.Delete]: true,
		});
	});

	it('should grant full access to administrators', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			// Doesn't matter what's in here
		};

		const result = buildAccessControlEntryForUser(acl, [getAdministratorRoleName()]);
		expect(result).toEqual({
			[AccessType.Read]: true,
			[AccessType.Create]: true,
			[AccessType.Update]: true,
			[AccessType.Delete]: true,
		});
	});

	it('should include permissions from the "everyone" base role', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			[BASE_ROLE_EVERYONE]: { read: true }, // Assuming you have BASE_ROLE_EVERYONE defined
		};

		const result = buildAccessControlEntryForUser(acl, []); // No explicit roles
		expect(result).toEqual({ [AccessType.Read]: true });
	});

	it('should throw an error for invalid ACL operations', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			role1: { invalidOperation: true } as any,
		};

		expect(() => buildAccessControlEntryForUser(acl, ['role1'])).toThrowError(
			'Encountered invalid ACL'
		);
	});
});

describe('buildFieldAccessControlEntryForUser', () => {
	it('should return prevented fields on a simple read field access call', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			user: {
				read: {
					fieldRestrictions: ['id'],
					rowFilter: true,
				},
			},
		};

		const result = buildFieldAccessControlEntryForUser(acl, ['user'], {});
		expect(result).toEqual({
			[AccessType.Read]: new Set(['id']),
		});
	});

	it('should merge prevented fields when using read and all operation types', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			user: {
				read: {
					fieldRestrictions: ['id'],
					rowFilter: true,
				},
				all: {
					fieldRestrictions: ['secureField'],
					rowFilter: true,
				},
			},
		};

		const result = buildFieldAccessControlEntryForUser(acl, ['user'], {});
		expect(result).toEqual({
			[AccessType.Read]: new Set(['id', 'secureField']),
			[AccessType.Create]: new Set(['secureField']),
			[AccessType.Update]: new Set(['secureField']),
		});
	});

	it('should return an empty set if no roles match', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			admin: { read: true },
		};
		const result = buildFieldAccessControlEntryForUser(acl, ['user'], {});
		expect(result).toEqual({});
	});

	it('should handle multiple roles with field restrictions', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			user: {
				read: {
					fieldRestrictions: ['id'],
					rowFilter: true,
				},
			},
			manager: {
				read: {
					fieldRestrictions: ['name', 'email'],
					rowFilter: true,
				},
			},
		};

		const result = buildFieldAccessControlEntryForUser(acl, ['user', 'manager'], {});
		expect(result).toEqual({
			[AccessType.Read]: new Set(['id', 'name', 'email']),
		});
	});

	it('should ignore access control values without fieldRestrictions', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			user: {
				read: true, // No field restrictions
			},
		};

		const result = buildFieldAccessControlEntryForUser(acl, ['user'], {});
		expect(result).toEqual({});
	});

	it('should handle field restrictions as a function of the context', () => {
		const acl: Partial<AccessControlList<any, AuthorizationContext>> = {
			user: {
				read: {
					fieldRestrictions: (context: AuthorizationContext) =>
						context.user?.roles?.includes('admin') ? [] : ['sensitiveData'],
					rowFilter: true,
				},
			},
		};

		const result1 = buildFieldAccessControlEntryForUser(acl, ['user'], {
			user: { roles: ['admin'] },
		});
		expect(result1).toEqual({});

		const result2 = buildFieldAccessControlEntryForUser(acl, ['user'], { user: { roles: [] } });
		expect(result2).toEqual({
			[AccessType.Read]: new Set(['sensitiveData']),
		});
	});
});

describe('accessFilterHasUnsetValues', () => {
	it('accepts filters whose values are all set', () => {
		expect(accessFilterHasUnsetValues({ ownerId: 'alice' })).toBe(false);
		expect(accessFilterHasUnsetValues({ ownerId: null })).toBe(false);
		expect(accessFilterHasUnsetValues({ tenantId_in: ['a', 'b'] })).toBe(false);
		expect(accessFilterHasUnsetValues({ owner: { id: 'alice' } })).toBe(false);
		expect(accessFilterHasUnsetValues({ _or: [{ ownerId: 'alice' }, { public: true }] })).toBe(
			false
		);
		expect(accessFilterHasUnsetValues({ createdAt_gt: new Date() })).toBe(false);
		expect(accessFilterHasUnsetValues({})).toBe(false);
	});

	it('rejects undefined values at any depth', () => {
		expect(accessFilterHasUnsetValues({ ownerId: undefined })).toBe(true);
		expect(accessFilterHasUnsetValues({ owner: { id: undefined } })).toBe(true);
		expect(accessFilterHasUnsetValues({ _or: [{ ownerId: undefined }, { public: true }] })).toBe(
			true
		);
		expect(accessFilterHasUnsetValues({ _and: [{ tenantId: 't' }, { ownerId: undefined }] })).toBe(
			true
		);
	});

	it('rejects arrays that are empty once nulls are removed', () => {
		expect(accessFilterHasUnsetValues({ tenantId_in: [] })).toBe(true);
		expect(accessFilterHasUnsetValues({ tenantId_in: [undefined] })).toBe(true);
		expect(accessFilterHasUnsetValues({ tenantId_in: [null] })).toBe(true);
		expect(accessFilterHasUnsetValues({ _or: [] })).toBe(true);
	});

	it('allows an empty _and, which places no condition either way', () => {
		expect(accessFilterHasUnsetValues({ _and: [] })).toBe(false);
	});
});
