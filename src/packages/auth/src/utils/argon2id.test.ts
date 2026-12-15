import { describe, it, expect } from 'vitest';
import { argon2IdOptions, hashPassword, verifyPassword, generateSalt } from './argon2id.js';

describe('Argon2', () => {
	it('should hash and verify a password', async () => {
		const passwordHash = await hashPassword('password');
		const isValid = await verifyPassword('password', passwordHash);

		expect(isValid).toBe(true);
	});

	it('should fail when password does not match hash', async () => {
		const passwordHash = await hashPassword('password');
		const isValid = await verifyPassword('not_password', passwordHash);

		expect(isValid).toBe(false);
	});

	it('should return a salt with random Uint8Array array', async () => {
		const salt = generateSalt();
		expect(salt).toBeInstanceOf(Uint8Array);
		expect(salt.length).toBe(16);
		// The salt should be random each time
		expect(salt).not.toEqual(generateSalt());
	});

	it('should use a different salt for each hash', async () => {
		const saltOf = (hash: string) => hash.split('$')[4];
		const first = await hashPassword('password');
		const second = await hashPassword('password');

		expect(saltOf(first)).not.toEqual(saltOf(second));
		expect(first).not.toEqual(second);
	});

	it('should give a new salt each time the options are spread', () => {
		const { salt: first } = { ...argon2IdOptions };
		const { salt: second } = { ...argon2IdOptions };

		expect(first).not.toEqual(second);
	});
});
