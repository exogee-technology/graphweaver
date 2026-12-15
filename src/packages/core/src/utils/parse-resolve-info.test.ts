import { buildSchema, graphql } from 'graphql';
import { describe, expect, test } from 'vitest';

import { ResolveTree, parseResolveInfo } from './parse-resolve-info.js';

const schema = buildSchema(`
	interface Named { name: String }
	type Album implements Named { name: String, year: Int }
	type Artist implements Named { name: String, albums(limit: Int): [Album] }
	type Query { artist: Artist }
`);

const resolveTreeFor = async (
	source: string,
	variableValues?: Record<string, unknown>
): Promise<ResolveTree | null> => {
	let tree: ResolveTree | null = null;
	const result = await graphql({
		schema,
		source,
		variableValues,
		rootValue: {
			artist: (_args: unknown, _context: unknown, info: any) => {
				tree = parseResolveInfo(info);
				return {};
			},
		},
	});
	expect(result.errors).toBeUndefined();
	return tree;
};

const artistFields = (tree: ResolveTree | null) =>
	Object.keys(tree?.fieldsByTypeName.Artist ?? {}).sort();

describe('parseResolveInfo', () => {
	test('follows @include and @skip whose condition is a variable', async () => {
		const tree = await resolveTreeFor(
			`query ($yes: Boolean!, $no: Boolean!) {
				artist { name @include(if: $yes) albums @skip(if: $no) { name } __typename @skip(if: $yes) }
			}`,
			{ yes: true, no: false }
		);
		expect(artistFields(tree)).toEqual(['albums', 'name']);

		const excluded = await resolveTreeFor(
			`query ($yes: Boolean!) { artist { name @skip(if: $yes) albums @include(if: false) { name } } }`,
			{ yes: true }
		);
		expect(artistFields(excluded)).toEqual([]);
	});

	test('keys fields by alias and gives their arguments, with variables filled in', async () => {
		const tree = await resolveTreeFor(
			`query ($limit: Int) { artist { recent: albums(limit: $limit) { year } } }`,
			{ limit: 3 }
		);
		expect(tree).toMatchObject({
			name: 'artist',
			alias: 'artist',
			fieldsByTypeName: {
				Artist: {
					recent: {
						name: 'albums',
						alias: 'recent',
						args: { limit: 3 },
						fieldsByTypeName: { Album: { year: { name: 'year' } } },
					},
				},
			},
		});
	});

	test('takes fields from fragments, under the type each one is on, and leaves out __typename', async () => {
		const tree = await resolveTreeFor(`
			query { artist { __typename ...ArtistName ... on Named { name } } }
			fragment ArtistName on Artist { albums { name } }
		`);
		expect(artistFields(tree)).toEqual(['albums']);
		expect(Object.keys(tree?.fieldsByTypeName.Named ?? {})).toEqual(['name']);
	});

	test('keeps each argument as the client sent it, out of sight of logs and comparisons', async () => {
		const tree = await resolveTreeFor(
			`query ($limit: Int!) { artist { literal: albums(limit: 2) { year } variable: albums(limit: $limit) { year } } }`,
			{ limit: 3 }
		);
		const { literal, variable } = tree?.fieldsByTypeName.Artist ?? {};

		expect(literal.argumentSources?.limit).toMatchObject({
			node: { kind: 'IntValue', value: '2' },
		});
		expect(String(literal.argumentSources?.limit.type)).toBe('Int');
		expect(literal.argumentSources?.limit.variableValue).toBeUndefined();

		expect(variable.argumentSources?.limit).toMatchObject({
			node: { kind: 'Variable', name: { value: 'limit' } },
			variableValue: 3,
		});
		expect(String(variable.argumentSources?.limit.type)).toBe('Int!');

		expect(Object.keys(literal)).not.toContain('argumentSources');
		expect(JSON.stringify(literal)).not.toContain('IntValue');
	});
});
