// @ts-expect-error This file is the only one we need for the bundle
import hashWasmArgon2 from 'hash-wasm/dist/argon2.umd.min.js';
import crypto from 'crypto';

// It's a UMD build, which Node loads as CommonJS, so the functions hang off the default export.
const { argon2id, argon2Verify } = hashWasmArgon2 as Pick<
	typeof import('hash-wasm'),
	'argon2id' | 'argon2Verify'
>;

export const generateSalt = (): Uint8Array => {
	const salt = new Uint8Array(16);
	// Fill the salt array with cryptographically secure random numbers.
	return crypto.getRandomValues(salt);
};

export const verifyPassword = async (password: string, hash: string): Promise<boolean> =>
	argon2Verify({
		hash,
		password,
	});

export const argon2IdOptions = {
	// A getter, so that every hash made by spreading these options gets its own salt. A salt
	// generated once here would be shared by every hash the process makes.
	get salt() {
		return generateSalt();
	},
	parallelism: 4,
	iterations: 3,
	memorySize: 65536,
	hashLength: 32,
	outputType: 'encoded' as const,
};

// The defaults below are taken from the argon2 package
// https://github.com/ranisalt/node-argon2/blob/master/argon2.cjs#L33
export const hashPassword = async (password: string): Promise<string> =>
	argon2id({
		password,
		...argon2IdOptions,
		salt: generateSalt(),
	});
