import { test } from 'node:test';
import gql from 'graphql-tag';
import assert from 'assert';
import Graphweaver from '@exogee/graphweaver-server';
import { graphweaverMetadata } from '@exogee/graphweaver';

test('should make arguments required unless they are marked nullable.', async () => {
	graphweaverMetadata.addQuery({
		name: 'argumentNullability',
		getType: () => String,
		args: {
			shorthand: () => String,
			full: { type: () => String },
			nullable: { type: () => String, nullable: true },
		},
		resolver: () => Promise.resolve('ok'),
	});

	const graphweaver = new Graphweaver();

	const response = await graphweaver.executeOperation<{
		__type: {
			fields: { name: string; args: { name: string; type: { kind: string } }[] }[];
		};
	}>({
		query: gql`
			query {
				__type(name: "Query") {
					fields {
						name
						args {
							name
							type {
								kind
							}
						}
					}
				}
			}
		`,
	});
	assert(response.body.kind === 'single');
	expect(response.body.singleResult.errors).toBeUndefined();

	const field = response.body.singleResult.data?.__type.fields.find(
		({ name }) => name === 'argumentNullability'
	);
	expect(field?.args).toEqual([
		{ name: 'shorthand', type: { kind: 'NON_NULL' } },
		{ name: 'full', type: { kind: 'NON_NULL' } },
		{ name: 'nullable', type: { kind: 'SCALAR' } },
	]);
});
