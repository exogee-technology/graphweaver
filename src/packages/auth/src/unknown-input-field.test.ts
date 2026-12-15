import {
	GraphQLInputType,
	Kind,
	OperationDefinitionNode,
	buildSchema,
	graphql,
	parse,
	typeFromAST,
} from 'graphql';
import { describe, expect, test } from 'vitest';
import type { ArgumentSource } from '@exogee/graphweaver';

import { unknownInputFieldError } from './unknown-input-field.js';

const typeDefinitions = (albumFilterFields: string) => `
	input AlbumsListFilter { ${albumFilterFields} artist: ArtistsListFilter }
	input ArtistsListFilter { name: String, albums: AlbumsListFilter }
	type Query { albums(filter: AlbumsListFilter): [String], artists(filter: ArtistsListFilter): [String] }
`;
const schema = buildSchema(
	typeDefinitions('title: String, description: String, descriptions: [String]')
);
const schemaWithoutDescription = buildSchema(
	typeDefinitions('title: String, descriptions: [String]')
);

// What graphql tells the client when the field really isn't there.
const realError = async (source: string, variableValues?: Record<string, unknown>) => {
	const result = await graphql({ schema: schemaWithoutDescription, source, variableValues });
	return result.errors?.[0]?.message;
};

// The filter argument as parseResolveInfo would hand it over.
const filterArgument = (source: string, variableValues?: Record<string, unknown>) => {
	const operation = parse(source).definitions[0] as OperationDefinitionNode;
	const field = operation.selectionSet.selections[0];
	if (field.kind !== Kind.FIELD) throw new Error('Expected a field.');
	const node = field.arguments?.find((argument) => argument.name.value === 'filter')?.value;
	if (!node) throw new Error('Expected a filter argument.');

	if (node.kind !== Kind.VARIABLE) {
		const fieldDefinition = schema.getQueryType()?.getFields()[field.name.value];
		return { node, type: fieldDefinition?.args[0].type } as ArgumentSource;
	}

	const variable = operation.variableDefinitions?.find(
		(definition) => definition.variable.name.value === node.name.value
	);
	return {
		node,
		type: variable && (typeFromAST(schema, variable.type as any) as GraphQLInputType),
		variableValue: variableValues?.[node.name.value],
	} as ArgumentSource;
};

const albumsListFilter = new Set(['AlbumsListFilter']);

describe('unknownInputFieldError', () => {
	test.each([
		['a literal', '{ albums(filter: { title: "Title", description: "Description" }) }'],
		[
			'a literal nested in another',
			'{ artists(filter: { albums: { description: "Description" } }) }',
		],
		[
			'a literal with nothing after the string',
			'{ albums(filter: { description: 5, title: "Title" }) }',
		],
	])('gives the message graphql gives for %s', async (_, source) => {
		expect(unknownInputFieldError(filterArgument(source), albumsListFilter, 'description')).toEqual(
			{ message: await realError(source), fromVariable: false }
		);
	});

	test.each([
		[
			'a variable',
			'query ($filter: AlbumsListFilter) { albums(filter: $filter) }',
			{ filter: { title: 'Title', description: 'Description' } },
		],
		[
			'a field nested in a variable',
			'query ($filter: ArtistsListFilter!) { artists(filter: $filter) }',
			{ filter: { albums: { artist: { albums: { description: 'Description' } } } } },
		],
	])('gives the message graphql gives for %s', async (_, source, variableValues) => {
		expect(
			unknownInputFieldError(
				filterArgument(source, variableValues),
				albumsListFilter,
				'description'
			)
		).toEqual({ message: await realError(source, variableValues), fromVariable: true });
	});

	test('only hides the field on the named types', () => {
		const source = '{ albums(filter: { description: "Description" }) }';
		expect(
			unknownInputFieldError(filterArgument(source), new Set(['ArtistsListFilter']), 'description')
		).toBeUndefined();
	});

	test('gives nothing when the client never sent the field', () => {
		const source = '{ albums(filter: { title: "Title" }) }';
		expect(
			unknownInputFieldError(filterArgument(source), albumsListFilter, 'description')
		).toBeUndefined();
	});
});
