import { createHash } from 'node:crypto';
import {
	DocumentNode,
	FragmentDefinitionNode,
	GraphQLSchema,
	Kind,
	OperationDefinitionNode,
	OperationTypeNode,
	print,
	validate,
	visit,
} from 'graphql';
// Apollo Client 3 has no exports map, so Node needs the full path to the ES module.
import { addTypenameToDocument } from '@apollo/client/utilities/index.js';
import { normaliseDocument } from '@exogee/graphweaver-apollo-client/normalise';

export type TrustedDocumentVariant = {
	/** The stable id a client sends in place of the operation. */
	id: string;

	/** The printed, normalised operation, with every fragment it depends on. */
	body: string;
};

export type TrustedDocument = TrustedDocumentVariant & {
	/**
	 * The same operation as an Apollo client will send it.
	 *
	 * Apollo Client runs every operation through `addTypenameToDocument` before the link chain sees
	 * it, so what a browser puts on the wire - and hashes - always carries `__typename` on every
	 * selection set. That is never the operation as written, so a client hashing its own documents
	 * would agree with nothing in the manifest. Both variants go into the safelist and either is
	 * accepted; the server executes whichever one the client actually asked for, which matters
	 * because `InMemoryCache` cannot normalise a result that came back without `__typename`.
	 *
	 * Undefined when the transform changes nothing - an operation selecting no nested fields, say -
	 * because then the two variants are the same document and one entry covers both.
	 */
	apollo?: TrustedDocumentVariant;

	operationName?: string;
	operationType: 'query' | 'mutation' | 'subscription';

	/** Where this came from, so build failures can point somewhere useful. */
	source: string;
};

export type ExtractedDocument = {
	document: DocumentNode;
	source: string;

	/**
	 * Built by enumerating what the Admin UI could send, rather than written out by someone. Those
	 * are expected not to match the schema now and then, so it isn't worth a warning when they
	 * don't.
	 */
	generated?: boolean;
};

export class TrustedDocumentError extends Error {}

/**
 * Print an operation the same way the client will, so both arrive at the same id.
 *
 * The implementation is shared with `@exogee/graphweaver-apollo-client` rather than duplicated -
 * if the two sides disagreed by so much as a newline, every id would differ and no client could
 * talk to the API. That module imports nothing but `graphql`.
 */
const normalise = (definitions: (OperationDefinitionNode | FragmentDefinitionNode)[]): string =>
	normaliseDocument({ kind: Kind.DOCUMENT, definitions });

export const hashDocument = (body: string) =>
	createHash('sha256').update(body, 'utf8').digest('hex');

/** Every fragment the operation uses, including fragments used by those fragments. */
const fragmentsFor = (
	operation: OperationDefinitionNode,
	fragments: Map<string, FragmentDefinitionNode>,
	source: string
): FragmentDefinitionNode[] => {
	const collected = new Map<string, FragmentDefinitionNode>();
	const queue: Array<OperationDefinitionNode | FragmentDefinitionNode> = [operation];

	while (queue.length) {
		const node = queue.shift()!;

		visit(node, {
			FragmentSpread(spread) {
				const name = spread.name.value;
				if (collected.has(name)) return;

				const fragment = fragments.get(name);
				if (!fragment) {
					throw new TrustedDocumentError(
						`${source}: operation "${operation.name?.value ?? '(anonymous)'}" uses fragment "${name}", which isn't defined in any of the files for this allow list.`
					);
				}

				collected.set(name, fragment);
				queue.push(fragment);
			},
		});
	}

	return [...collected.values()];
};

/**
 * Whether every field the operation selects at its root exists in the schema. When one doesn't,
 * the operation belongs to something this API doesn't have - a sign-in method that isn't set up,
 * say - rather than being a mistake.
 */
const rootFieldsExist = (schema: GraphQLSchema, operation: OperationDefinitionNode) => {
	const rootType = schema.getRootType(operation.operation as OperationTypeNode);
	if (!rootType) return false;

	const fields = rootType.getFields();

	return operation.selectionSet.selections.every(
		(selection) =>
			selection.kind !== Kind.FIELD ||
			selection.name.value === '__typename' ||
			Boolean(fields[selection.name.value])
	);
};

/**
 * Turn loaded documents into trusted documents: one entry per operation, each carrying the
 * fragments it needs, validated against the schema and keyed by a hash of its printed body.
 */
export type BuildOptions = {
	/**
	 * What to do with a document that doesn't validate against the schema.
	 *
	 * `throw` for anything the developer wrote: a typo should fail the build rather than quietly
	 * dropping an operation their app depends on.
	 *
	 * `skip` for the Admin UI's documents. Those are a superset of what the Admin UI can actually
	 * send against this API - a create mutation for every entity, say, including read only ones
	 * that have none, or the mutations of every sign-in method whether it's set up or not. If the
	 * schema has no such operation then the Admin UI can't send it either, so dropping it is
	 * right, and the schema is a better authority on that than trying to mirror the Admin UI's
	 * own conditions here.
	 *
	 * A skipped document that was written out by hand, and whose operations all exist in the
	 * schema, is a different matter: the feature is on and the document is wrong, so the Admin UI
	 * will fail when it sends it. That gets a warning rather than going quietly.
	 */
	onInvalid?: 'throw' | 'skip';
};

export const buildTrustedDocuments = (
	extracted: ExtractedDocument[],
	schema?: GraphQLSchema,
	{ onInvalid = 'throw' }: BuildOptions = {}
): TrustedDocument[] => {
	const fragments = new Map<string, FragmentDefinitionNode>();
	const fragmentSources = new Map<string, string>();
	const operations: Array<{
		operation: OperationDefinitionNode;
		source: string;
		generated?: boolean;
	}> = [];

	for (const { document, source, generated } of extracted) {
		for (const definition of document.definitions) {
			if (definition.kind === Kind.FRAGMENT_DEFINITION) {
				const name = definition.name.value;
				const existing = fragments.get(name);

				// Two different fragments under one name would make the document that spreads them
				// ambiguous, so refuse rather than silently picking one.
				if (existing && print(existing) !== print(definition)) {
					throw new TrustedDocumentError(
						`Fragment "${name}" is defined twice with different contents, in ${fragmentSources.get(name)} and ${source}.`
					);
				}

				fragments.set(name, definition);
				fragmentSources.set(name, source);
			} else if (definition.kind === Kind.OPERATION_DEFINITION) {
				operations.push({ operation: definition, source, generated });
			}
		}
	}

	const documents: TrustedDocument[] = [];
	const errors: string[] = [];
	const seen = new Map<string, string>();

	for (const { operation, source, generated } of operations) {
		let document: DocumentNode;

		try {
			document = {
				kind: Kind.DOCUMENT,
				definitions: [operation, ...fragmentsFor(operation, fragments, source)],
			};
		} catch (error) {
			errors.push(error instanceof Error ? error.message : String(error));
			continue;
		}

		if (schema) {
			const validationErrors = validate(schema, document);

			if (validationErrors.length) {
				if (onInvalid === 'throw') {
					for (const validationError of validationErrors) {
						const line = validationError.locations?.[0]?.line;
						errors.push(`${source}${line ? `:${line}` : ''}: ${validationError.message}`);
					}
				} else if (!generated && rootFieldsExist(schema, operation)) {
					console.warn(
						`${source}: "${operation.name?.value ?? '(anonymous)'}" doesn't match the schema, so it hasn't been trusted and will fail when it's sent: ${validationErrors.map(({ message }) => message).join(' ')}`
					);
				}
				continue;
			}
		}

		const body = normalise(
			document.definitions as (OperationDefinitionNode | FragmentDefinitionNode)[]
		);
		const id = hashDocument(body);

		// The same operation written out twice hashes to the same id, which is harmless.
		const previous = seen.get(id);
		if (previous) continue;
		seen.set(id, source);

		// Apollo's own transform rather than our reading of it: the whole point is to arrive at the
		// byte-for-byte document its clients send, and a subtle difference here would reject every
		// request from them with nothing to show why.
		const apolloBody = normalise(
			addTypenameToDocument(document).definitions as (
				OperationDefinitionNode | FragmentDefinitionNode
			)[]
		);

		documents.push({
			id,
			body,
			apollo: apolloBody === body ? undefined : { id: hashDocument(apolloBody), body: apolloBody },
			operationName: operation.name?.value,
			operationType: operation.operation,
			source,
		});
	}

	// Apollo's manifest tooling maps operation name -> id, so two documents sharing a name would
	// silently resolve to whichever was written last. Ours matches on the body and wouldn't care,
	// but a duplicate name is a bug in its own right - it makes logs ambiguous and breaks
	// graphql-codegen too - so refuse rather than emit a manifest that only half works.
	const sourcesByOperationName = new Map<string, string>();

	for (const document of documents) {
		if (!document.operationName) {
			// Only a problem for Apollo's tooling, which can't look up what it can't name. Ours is
			// keyed on the body, so this still works with the link we ship.
			console.warn(
				`${document.source}: this operation has no name, so it can't be looked up by name in the client manifest. Give it one if you want to use Apollo's persisted query tooling.`
			);
			continue;
		}

		const previous = sourcesByOperationName.get(document.operationName);

		if (previous) {
			errors.push(
				`Two different operations are both called "${document.operationName}", in ${previous} and ${document.source}. Operation names have to be unique within an allow list - rename one of them.`
			);
		} else {
			sourcesByOperationName.set(document.operationName, document.source);
		}
	}

	if (errors.length) {
		throw new TrustedDocumentError(
			`Found ${errors.length} problem${errors.length === 1 ? '' : 's'} with your trusted documents:\n\n  ${errors.join('\n  ')}\n`
		);
	}

	return documents;
};
