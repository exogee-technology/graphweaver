import type { AddressInfo } from 'node:net';
import { createServer } from 'node:net';
import { HttpRequest, InvocationContext } from '@azure/functions';
import { graphweaverMetadata } from '@exogee/graphweaver';
import { beforeAll, describe, expect, test } from 'vitest';

import Graphweaver from './index.js';
import type { GraphweaverConfig } from './config.js';

/**
 * GraphQL Armor and the server integrations don't declare support for the version of Apollo Server
 * we use, so nothing but these tests says they work with it. The v3 migration notes tell projects to
 * silence the peer dependency warnings on the strength of them.
 */
const graphweaver = (graphQLArmorOptions?: GraphweaverConfig<any>['graphQLArmorOptions']) =>
	new Graphweaver({ adminMetadata: { enabled: false }, graphQLArmorOptions });

const query = '{ hello }';
const world = { data: { hello: 'world' } };

beforeAll(() => {
	graphweaverMetadata.addQuery({
		name: 'hello',
		getType: () => String,
		resolver: async () => 'world',
	});
});

describe('GraphQL Armor', () => {
	const errorFrom = async (
		source: string,
		options?: GraphweaverConfig<any>['graphQLArmorOptions']
	): Promise<string | undefined> => {
		try {
			const { body } = await graphweaver(options).executeOperation({ query: source });
			return body.kind === 'single' ? body.singleResult.errors?.[0]?.message : undefined;
		} catch (error) {
			// Rules that run while parsing throw instead.
			return (error as Error).message;
		}
	};

	const nested = '{ __schema { types { fields { type { ofType { name } } } } } }';
	const aliases = Array.from({ length: 30 }, (_, index) => `a${index}: hello`).join(' ');

	test('allows an ordinary query', async () => {
		expect(await errorFrom(query)).toBeUndefined();
	});

	test.each([
		['depth', nested, { maxDepth: { n: 3, ignoreIntrospection: false } }, /depth limit of 3/],
		['cost', nested, { costLimit: { maxCost: 5, ignoreIntrospection: false } }, /Cost limit of 5/],
		['aliases', `{ ${aliases} }`, undefined, /Aliases limit of 15/],
		['directives', `{ hello ${'@a '.repeat(60)} }`, undefined, /Directives limit of 50/],
		['tokens', `{ ${'hello '.repeat(1500)} }`, undefined, /Token limit of 1000/],
	])('limits %s', async (_, source, options, message) => {
		expect(await errorFrom(source, options)).toMatch(message);
	});

	test('hides field suggestions', async () => {
		expect(await errorFrom('{ helo }')).toContain('[Suggestion hidden]');
	});
});

describe('integrations', () => {
	const headers = { 'content-type': 'application/json' };
	const body = JSON.stringify({ query });

	test('AWS Lambda', async () => {
		const event = {
			httpMethod: 'POST',
			path: '/',
			headers,
			multiValueHeaders: {},
			queryStringParameters: null,
			multiValueQueryStringParameters: null,
			body,
			isBase64Encoded: false,
		};

		const response = await graphweaver().handler()(event as any, {} as any, () => {});
		expect(response).toMatchObject({ statusCode: 200 });
		expect(JSON.parse((response as { body: string }).body)).toEqual(world);
	});

	test('Azure Functions', async () => {
		const request = new HttpRequest({
			method: 'POST',
			url: 'http://localhost/graphql',
			headers,
			body: { string: body },
		});

		const response = (await graphweaver().azureHandler()(request, new InvocationContext())) as {
			status: number;
			body: string;
		};
		expect(response.status).toBe(200);
		expect(JSON.parse(response.body)).toEqual(world);
	});

	test('Fastify', async () => {
		const port = await new Promise<number>((resolve) => {
			const probe = createServer().listen(0, '127.0.0.1', () => {
				const { port } = probe.address() as AddressInfo;
				probe.close(() => resolve(port));
			});
		});

		const app = graphweaver();
		await app.start({ host: '127.0.0.1', port, path: '/' });

		try {
			const response = await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', headers, body });
			expect(response.status).toBe(200);
			expect(await response.json()).toEqual(world);
		} finally {
			await app.server.stop();
		}
	});
});
