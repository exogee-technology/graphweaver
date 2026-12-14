import { before, beforeEach, describe, test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'assert';
import Graphweaver from '@exogee/graphweaver-server';
import { BaseDataProvider } from '@exogee/graphweaver';
import {
	AuthenticationBaseEntity,
	CredentialStorage,
	hashPassword,
	OneTimePassword,
	OneTimePasswordData,
	Password,
	setAddUserToContext,
	setImplicitAllow,
	UserProfile,
} from '@exogee/graphweaver-auth';

const CODE = '123456';

type Otp = AuthenticationBaseEntity<OneTimePasswordData>;

let otps: Otp[] = [];

const matches = (otp: Otp, filter: any) =>
	otp.userId === filter.userId &&
	(filter.data === undefined ||
		(otp.data.code === filter.data.code && String(otp.data.redeemedAt) === filter.data.redeemedAt)) &&
	(filter.createdAt_gt === undefined || otp.createdAt > filter.createdAt_gt);

/** Keeps codes in memory, matching them the way a database would. */
class OTPBackendProvider extends BaseDataProvider<Otp> {
	async withTransaction<T>(callback: () => Promise<T>) {
		return callback();
	}
	async find(filter: any) {
		return otps.filter((otp) => matches(otp, filter)).map((otp) => structuredClone(otp));
	}
	async findOne(filter: any) {
		const otp = filter.id
			? otps.find(({ id }) => id === filter.id)
			: otps.find((otp) => matches(otp, filter));
		return otp ? structuredClone(otp) : null;
	}
	async updateOne(id: string, { data }: Partial<Otp>) {
		const otp = otps.find((otp) => otp.id === id)!;
		otp.data = { ...otp.data, ...data };
		return structuredClone(otp);
	}
}

export const oneTimePassword = new OneTimePassword({
	provider: new OTPBackendProvider('oneTimePassword'),
	sendOTP: async () => true,
});

const user: CredentialStorage = { id: '1', username: 'test', password: 'test123' };

class PasswordBackendProvider extends BaseDataProvider<CredentialStorage> {
	async findOne() {
		return { ...user, password: await hashPassword(user.password ?? '') };
	}
}

export const password = new Password({
	provider: new PasswordBackendProvider('password'),
	getUserProfile: async () => new UserProfile({ id: user.id, username: user.username }),
});

setAddUserToContext(async () => user);
setImplicitAllow(true);

const graphweaver = new Graphweaver();

let token = '';

const verify = async (code: string) => {
	const response = await graphweaver.executeOperation<{ result: { authToken: string } }>({
		http: { headers: new Headers({ authorization: token }) } as any,
		query: gql`
			mutation verifyOTPChallenge($code: String!) {
				result: verifyOTPChallenge(code: $code) {
					authToken
				}
			}
		`,
		variables: { code },
	});
	assert(response.body.kind === 'single');
	return response.body.singleResult;
};

describe('One Time Password Authentication - Failed attempts', () => {
	before(async () => {
		const response = await graphweaver.executeOperation<{
			loginPassword: { authToken: string };
		}>({
			query: gql`
				mutation {
					loginPassword(username: "test", password: "test123") {
						authToken
					}
				}
			`,
		});
		assert(response.body.kind === 'single');
		token = response.body.singleResult.data?.loginPassword.authToken ?? '';
		assert(token);
	});

	beforeEach(() => {
		otps = [
			{
				id: '1',
				userId: user.id,
				type: 'OneTimePasswordChallenge' as any,
				data: { code: CODE, redeemedAt: 'null' },
				createdAt: new Date(),
			},
		];
	});

	test('should still accept the right code after a few wrong ones.', async () => {
		for (let attempt = 0; attempt < 4; attempt++) {
			const result = await verify('000000');
			assert(result.errors?.length);
		}

		const result = await verify(CODE);
		assert.strictEqual(result.errors, undefined);
		assert(result.data?.result.authToken.startsWith('Bearer '));
	});

	test('should stop accepting the right code once too many wrong ones have been tried.', async () => {
		for (let attempt = 0; attempt < 5; attempt++) {
			const result = await verify('000000');
			assert(result.errors?.length);
		}

		const result = await verify(CODE);
		assert(result.errors?.length);
		assert.strictEqual(result.data?.result ?? null, null);
		assert.notStrictEqual(otps[0].data.redeemedAt, 'null');
	});
});
