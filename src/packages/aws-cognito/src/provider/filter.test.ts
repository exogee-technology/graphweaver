import { describe, expect, test } from 'vitest';

import { cognitoUserFields, CognitoUserRecord } from '../entities/graphql-entity.js';
import { matchesFilter, requiredId } from './filter.js';

const user = (name: string, overrides: Partial<CognitoUserRecord> = {}): CognitoUserRecord => ({
	id: name,
	Username: name,
	Enabled: true,
	UserStatus: 'CONFIRMED',
	Attributes: [{ Name: 'email', Value: `${name}@example.com` }],
	Groups: [],
	...overrides,
});

const pool = [
	user('alice', { Groups: ['users'] }),
	user('bob', { Enabled: false, Groups: ['admins', 'users'] }),
	user('carol', { Attributes: [], UserStatus: 'FORCE_CHANGE_PASSWORD' }),
];

const idsMatching = (filter: Record<string, unknown> | undefined) =>
	pool.filter((record) => matchesFilter(cognitoUserFields(record), filter)).map(({ id }) => id);

describe('matchesFilter', () => {
	test('an absent or empty filter matches everyone', () => {
		expect(idsMatching(undefined)).toEqual(['alice', 'bob', 'carol']);
		expect(idsMatching({})).toEqual(['alice', 'bob', 'carol']);
	});

	test('applies an access control filter combined with a filter on another user', () => {
		// This is what @ApplyAccessControlList passes when Alice asks for Bob.
		expect(idsMatching({ _and: [{ id: 'bob' }, { id: 'alice' }] })).toEqual([]);
		expect(idsMatching({ _and: [{ id_in: ['alice', 'bob'] }, { id: 'alice' }] })).toEqual([
			'alice',
		]);
		expect(idsMatching({ _and: [{ email_ilike: '%' }, { id: 'alice' }] })).toEqual(['alice']);
	});

	test('applies every key of a filter alongside _and and _or', () => {
		expect(idsMatching({ _or: [{ id: 'bob' }, { id: 'carol' }], enabled: true })).toEqual([
			'carol',
		]);
		expect(idsMatching({ _and: [{ enabled: true }], id: 'bob' })).toEqual([]);
	});

	test('supports _or and _not', () => {
		expect(idsMatching({ _or: [{ id: 'alice' }, { id: 'carol' }] })).toEqual(['alice', 'carol']);
		expect(idsMatching({ _or: [] })).toEqual([]);
		expect(idsMatching({ _not: { id: 'bob' } })).toEqual(['alice', 'carol']);
		expect(idsMatching({ _not: { _or: [{ id: 'bob' }, { id: 'carol' }] } })).toEqual(['alice']);
	});

	test('filters on every field the entity exposes', () => {
		expect(idsMatching({ username: 'bob' })).toEqual(['bob']);
		expect(idsMatching({ enabled: false })).toEqual(['bob']);
		expect(idsMatching({ email: 'alice@example.com' })).toEqual(['alice']);
		expect(idsMatching({ email: null })).toEqual(['carol']);
		expect(idsMatching({ userStatus: 'FORCE_CHANGE_PASSWORD' })).toEqual(['carol']);
		expect(idsMatching({ groups: 'admins,users' })).toEqual(['bob']);
		expect(idsMatching({ attributes: '[]' })).toEqual(['carol']);
	});

	test('supports the operators Graphweaver generates for these fields', () => {
		expect(idsMatching({ id_in: ['alice', 'carol'] })).toEqual(['alice', 'carol']);
		expect(idsMatching({ id_nin: ['alice', 'carol'] })).toEqual(['bob']);
		expect(idsMatching({ id_ne: 'bob' })).toEqual(['alice', 'carol']);
		expect(idsMatching({ email_null: true })).toEqual(['carol']);
		expect(idsMatching({ email_null: false })).toEqual(['alice', 'bob']);
		expect(idsMatching({ email_notnull: true })).toEqual(['alice', 'bob']);
		expect(idsMatching({ groups_like: '%admins%' })).toEqual(['bob']);
		expect(idsMatching({ email_ilike: 'BOB@%' })).toEqual(['bob']);
		expect(idsMatching({ email_like: 'BOB@%' })).toEqual([]);
		expect(idsMatching({ username_like: 'a_ice' })).toEqual(['alice']);
		expect(idsMatching({ email_like: 'alice@example.co.' })).toEqual([]);
		expect(idsMatching({ email_like: '.*' })).toEqual([]);
	});

	test('throws rather than matching when it cannot evaluate part of a filter', () => {
		const alice = cognitoUserFields(pool[0]);
		expect(() => matchesFilter(alice, { id_regex: '.*' })).toThrow(/not supported/);
		expect(() => matchesFilter(alice, { phone: '123' })).toThrow(/not supported/);
		expect(() => matchesFilter(alice, { phone_in: ['123'] })).toThrow(/not supported/);
		expect(() => matchesFilter(alice, { _and: { id: 'alice' } })).toThrow(/list of filters/);
		expect(() => matchesFilter(alice, { _or: null })).toThrow(/list of filters/);
		expect(() => matchesFilter(alice, { _not: null })).toThrow(/expects a filter/);
		expect(() => matchesFilter(alice, { id_in: 'alice' })).toThrow(/list of values/);
	});
});

describe('requiredId', () => {
	test('finds an id every matching user must have', () => {
		expect(requiredId({ id: 'alice' })).toBe('alice');
		expect(requiredId({ id: 'alice', enabled: true })).toBe('alice');
		expect(requiredId({ _and: [{ email: 'x' }, { _and: [{ id: 'alice' }] }] })).toBe('alice');
	});

	test('finds none when users with other ids could match', () => {
		expect(requiredId(undefined)).toBeUndefined();
		expect(requiredId({ id_in: ['alice'] })).toBeUndefined();
		expect(requiredId({ _or: [{ id: 'alice' }] })).toBeUndefined();
		expect(requiredId({ _not: { id: 'alice' } })).toBeUndefined();
	});
});
