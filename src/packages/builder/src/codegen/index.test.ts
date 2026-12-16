import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
	DateScalar,
	DecimalScalar,
	GraphQLBigInt,
	GraphQLJSON,
	GraphQLNanoDuration,
	GraphQLNanoTimestamp,
	ISODateStringScalar,
	TimeScalar,
} from '@exogee/graphweaver-scalars';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { codeGenerator } from './index.js';

const builderPackage = path.resolve(import.meta.dirname, '../..');

// Codegen matches scalars by name, so take the names from the scalars themselves.
const schema = `
	${[
		ISODateStringScalar,
		DateScalar,
		DecimalScalar,
		TimeScalar,
		GraphQLJSON,
		GraphQLBigInt,
		GraphQLNanoDuration,
		GraphQLNanoTimestamp,
	]
		.map(({ name }) => `scalar ${name}`)
		.join('\n')}

	scalar UserScalar

	enum BookingStatus {
		CONFIRMED
		CANCELLED
	}

	type Booking {
		id: ID!
		createdAt: ISOString!
		day: DateScalar!
		price: Decimal!
		startsAt: Time!
		metadata: JSON!
		views: BigInt!
		duration: NanoDuration!
		timestamp: NanoTimestamp!
		custom: UserScalar!
		status: BookingStatus!
	}

	input GuestInput {
		name: String!
		bornOn: DateScalar!
	}

	input BookingInput {
		createdAt: ISOString!
		day: DateScalar!
		price: Decimal!
		startsAt: Time!
		metadata: JSON!
		status: BookingStatus!
		guests: [GuestInput!]!
	}

	input BookingFilter {
		createdAt_gt: ISOString
		_and: [BookingFilter!]
	}

	type Query {
		bookings(filter: BookingFilter): [Booking!]!
		ping: Boolean!
	}

	type Mutation {
		createBooking(input: BookingInput!): Booking!
	}
`;

const document = (contents: string) =>
	`import { gql } from '@apollo/client';\n\nexport const operation = gql\`${contents}\`;\n`;

describe('codeGenerator', () => {
	const originalFolder = process.cwd();
	let root: string;

	beforeEach(() => {
		root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'graphweaver-codegen-')));
		vi.spyOn(console, 'log').mockImplementation(() => {});
	});

	afterEach(() => {
		process.chdir(originalFolder);
		fs.rmSync(root, { recursive: true, force: true });
		vi.restoreAllMocks();
	});

	test(
		'generates types that compile strictly, for operations in the app and in a sibling app',
		{ timeout: 60_000 },
		async () => {
			const files = {
				'tsconfig.json': JSON.stringify({
					compilerOptions: {
						target: 'esnext',
						module: 'esnext',
						moduleResolution: 'bundler',
						strict: true,
						noUnusedLocals: true,
						skipLibCheck: true,
						noEmit: true,
						types: [],
					},
					include: ['backend/src', 'sibling/src'],
				}),
				'backend/src/create-booking.ts': document(`
					mutation CreateBooking($input: BookingInput!) {
						createBooking(input: $input) {
							createdAt
							day
							price
							startsAt
							metadata
							views
							duration
							timestamp
							custom
							status
						}
					}
				`),
				// Uses no input types or enums, so it must not import the shared types either.
				'backend/src/ping.ts': document('query Ping { ping }'),
				'sibling/src/bookings.ts': document(`
					query Bookings($filter: BookingFilter) {
						bookings(filter: $filter) {
							id
							createdAt
						}
					}
				`),
				'backend/src/usage.ts': `
					import type {
						CreateBookingMutation,
						CreateBookingMutationVariables,
					} from './create-booking.generated';
					import { type BookingInput, BookingStatus, type Scalars } from './types.generated';

					type Equal<A, B> =
						(<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
					const check = <_T extends true>() => {};

					type Booking = CreateBookingMutation['createBooking'];
					check<Equal<Booking['createdAt'], string>>();
					check<Equal<Booking['day'], string>>();
					check<Equal<Booking['price'], string>>();
					check<Equal<Booking['startsAt'], string>>();
					check<Equal<Booking['metadata'], unknown>>();
					check<Equal<Booking['views'], unknown>>();
					check<Equal<Booking['duration'], unknown>>();
					check<Equal<Booking['timestamp'], unknown>>();
					check<Equal<Booking['custom'], unknown>>();

					check<Equal<Scalars['ISOString'], { input: string; output: string }>>();
					check<Equal<Scalars['JSON'], { input: unknown; output: unknown }>>();

					// One declaration of each input type, so what one file builds another accepts.
					const input: BookingInput = {
						createdAt: '2026-01-01T00:00:00.000Z',
						day: '2026-01-01',
						price: '10.50',
						startsAt: '09:00:00',
						metadata: { any: ['thing'] },
						status: BookingStatus.Confirmed,
						guests: [{ name: 'Ada', bornOn: '1815-12-10' }],
					};
					export const variables: CreateBookingMutationVariables = { input };
				`,
				'sibling/src/usage.ts': `
					import type { BookingsQueryVariables } from './bookings.generated';

					export const variables: BookingsQueryVariables = {
						filter: { _and: [{ createdAt_gt: '2026-01-01T00:00:00.000Z' }] },
					};
				`,
			};
			for (const [file, contents] of Object.entries(files)) {
				fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
				fs.writeFileSync(path.join(root, file), contents);
			}
			fs.symlinkSync(path.join(builderPackage, 'node_modules'), path.join(root, 'node_modules'));

			process.chdir(path.join(root, 'backend'));
			await codeGenerator(schema, { watchForFileChangesInPaths: ['../sibling/src'] });

			const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
			const createBooking = read('backend/src/create-booking.generated.ts');
			const ping = read('backend/src/ping.generated.ts');
			const bookings = read('sibling/src/bookings.generated.ts');

			for (const operations of [createBooking, ping, bookings]) {
				expect(operations).not.toMatch(
					/(type|enum|interface) (BookingInput|GuestInput|BookingFilter|BookingStatus)\b/
				);
			}
			expect(createBooking).toMatch(/import .*Types from '\.\/types\.generated'/);
			expect(bookings).toMatch(/import .*Types from '\.\.\/\.\.\/backend\/src\/types\.generated'/);
			expect(ping).not.toContain('types.generated');

			const typescript = path.join(builderPackage, 'node_modules/typescript/bin/tsc');
			const typeCheck = () => {
				try {
					return execFileSync(process.execPath, [typescript, '--project', root], {
						encoding: 'utf8',
						stdio: 'pipe',
					});
				} catch (error) {
					// tsc prints what's wrong to stdout, which the error from execFileSync leaves out.
					return (error as { stdout: string }).stdout;
				}
			};
			expect(typeCheck()).toBe('');
		}
	);
});
