import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildSchema, Kind, OperationDefinitionNode } from 'graphql';

import { buildTrustedDocuments, ExtractedDocument } from './extract.js';
import { ADMIN_UI_PACKAGES, findPackageDirectory, loadPackageDocuments } from './index.js';

/**
 * These scan the Admin UI's packages as they're built in this repository, so they need a build
 * first, which CI runs before the unit tests. The examples stand in for a project: one with auth
 * and one without.
 */
const repository = path.resolve(__dirname, '../../../..');
const withAuth = path.join(repository, 'examples/rest-with-auth');
const withoutAuth = path.join(repository, 'examples/sqlite');

const AUTH_UI = '@exogee/graphweaver-auth-ui-components';
const ADMIN_UI = '@exogee/graphweaver-admin-ui';

const operationsIn = (documents: ExtractedDocument[]) =>
	documents.flatMap(({ document, source }) =>
		document.definitions
			.filter((definition): definition is OperationDefinitionNode => {
				return definition.kind === Kind.OPERATION_DEFINITION;
			})
			.map((operation) => ({ name: operation.name?.value, source }))
	);

/** The sign-in mutations a password-only API has, and nothing else from the auth UI. */
const passwordOnly = buildSchema(`
	type Token { authToken: String! }
	type Query { _empty: Boolean }
	type Mutation {
		loginPassword(username: String!, password: String!): Token!
		challengePassword(password: String!): Token!
		sendResetPasswordLink(username: String!): Boolean!
		resetPassword(password: String!, token: String!): Boolean!
	}
`);

describe('Admin UI packages', () => {
	let cwd: ReturnType<typeof vi.spyOn>;

	const runFrom = (directory: string) => cwd.mockReturnValue(directory);

	beforeEach(() => {
		cwd = vi.spyOn(process, 'cwd');
	});

	afterEach(() => {
		cwd.mockRestore();
	});

	describe('findPackageDirectory', () => {
		it("finds every one of them for a project with auth, even those the project doesn't list", () => {
			runFrom(withAuth);

			for (const name of ADMIN_UI_PACKAGES) {
				expect(findPackageDirectory(name), name).toBeDefined();
			}
		});

		it("finds no auth UI for a project that doesn't have it", () => {
			runFrom(withoutAuth);

			expect(findPackageDirectory(AUTH_UI)).toBeUndefined();
			expect(findPackageDirectory(ADMIN_UI)).toBeDefined();
		});
	});

	describe('loadPackageDocuments', () => {
		it("finds each sign-in method's documents where they live, in what the package publishes", async () => {
			runFrom(withAuth);

			const operations = operationsIn(await loadPackageDocuments(AUTH_UI));
			const login = operations.find(({ name }) => name === 'loginPassword');

			expect(login?.source).toBe(`${AUTH_UI}/lib/components/password/login/graphql.js`);
			expect(operations.map(({ name }) => name)).toEqual(
				expect.arrayContaining([
					'challengePassword',
					'sendChallengeMagicLink',
					'verifyOTPChallenge',
					'passkeyGenerateAuthenticationOptions',
					'canEnrolWallet',
				])
			);
		});

		it('only finds named operations, since an allow list tells them apart by name', async () => {
			runFrom(withAuth);

			for (const name of ADMIN_UI_PACKAGES) {
				for (const operation of operationsIn(await loadPackageDocuments(name))) {
					expect(operation.name, operation.source).toBeTruthy();
				}
			}
		});

		it("finds the trace viewer's query in the Admin UI", async () => {
			runFrom(withoutAuth);

			const operations = operationsIn(await loadPackageDocuments(ADMIN_UI));

			expect(operations).toContainEqual({
				name: 'TraceViewerSpans',
				source: `${ADMIN_UI}/dist/pages/analytics/graphql.js`,
			});
		});

		it("is empty for a package that isn't installed", async () => {
			runFrom(withoutAuth);

			expect(await loadPackageDocuments(AUTH_UI)).toEqual([]);
		});
	});

	describe('trusting them', () => {
		let warn: ReturnType<typeof vi.spyOn>;

		beforeEach(() => {
			warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		});

		afterEach(() => {
			warn.mockRestore();
		});

		const trusted = async (schema: ReturnType<typeof buildSchema>) => {
			const documents: ExtractedDocument[] = [];
			for (const name of ADMIN_UI_PACKAGES) documents.push(...(await loadPackageDocuments(name)));

			return buildTrustedDocuments(documents, schema, { onInvalid: 'skip' })
				.map(({ operationName }) => operationName)
				.sort();
		};

		it('trusts the mutations of the sign-in methods the schema has, and no others', async () => {
			runFrom(withAuth);

			expect(await trusted(passwordOnly)).toEqual([
				'challengePassword',
				'loginPassword',
				'resetPassword',
				'sendResetPasswordLink',
			]);

			// Each of the others is missing from the schema, not wrong, so none of them is worth a warning.
			expect(warn).not.toHaveBeenCalled();
		});

		it("trusts the trace viewer's query only when the schema has traces", async () => {
			runFrom(withoutAuth);

			const withTraces = buildSchema(`
				scalar JSON
				type Trace {
					id: ID!
					spanId: String!
					traceId: String!
					parentId: String
					name: String!
					timestamp: String!
					duration: String!
					attributes: JSON
				}
				input TracesListFilter { traceId: String }
				enum Sort { ASC DESC }
				input TracesOrderBy { timestamp: Sort }
				input TracesPaginationInput { orderBy: TracesOrderBy }
				type Query { traces(filter: TracesListFilter, pagination: TracesPaginationInput): [Trace!]! }
			`);

			expect(await trusted(passwordOnly)).not.toContain('TraceViewerSpans');
			expect(await trusted(withTraces)).toContain('TraceViewerSpans');
		});

		it('warns about a document for a method the schema has, when the two disagree', async () => {
			runFrom(withAuth);

			// The magic link challenge selects nothing, so it only works if the mutation returns a scalar.
			const tokenReturningMagicLink = buildSchema(`
				type Token { authToken: String! }
				type Query { _empty: Boolean }
				type Mutation { sendChallengeMagicLink: Token! }
			`);

			expect(await trusted(tokenReturningMagicLink)).toEqual([]);
			expect(warn).toHaveBeenCalledOnce();
			expect(warn.mock.calls[0][0]).toContain(
				`${AUTH_UI}/lib/components/magic-link/challenge/graphql.js: "sendChallengeMagicLink"`
			);
		});
	});
});
