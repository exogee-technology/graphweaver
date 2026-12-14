// Builds the tree of fields a resolver was asked for, in the shape graphql-parse-resolve-info
// gives, which Graphweaver has exposed as ResolveTree. That package reads variables the way
// graphql 16 stores them, so under graphql 17 it got @include and @skip wrong when their
// condition was a variable. This version asks graphql for directive and argument values.
// Based on graphql-parse-resolve-info by Benjie Gillam (MIT).
import {
	FieldNode,
	FragmentDefinitionNode,
	GraphQLCompositeType,
	GraphQLField,
	GraphQLIncludeDirective,
	GraphQLInputType,
	GraphQLResolveInfo,
	GraphQLSkipDirective,
	InlineFragmentNode,
	Kind,
	SelectionNode,
	ValueNode,
	getArgumentValues,
	getDirectiveValues,
	getNamedType,
	isCompositeType,
	isUnionType,
} from 'graphql';

export interface FieldsByTypeName {
	[typeName: string]: {
		[alias: string]: ResolveTree;
	};
}

/**
 * An argument as the client sent it, before graphql coerced it into `args`.
 */
export interface ArgumentSource {
	/** The argument as written in the operation: a literal value, or a reference to a variable. */
	node: ValueNode;
	/** The type the client's value was checked against: the variable's declared type for a variable, otherwise the argument's. */
	type: GraphQLInputType;
	/** For an argument passed as a variable, the variable's value as the client sent it. */
	variableValue?: unknown;
}

export interface ResolveTree {
	name: string;
	alias: string;
	args: { [argName: string]: unknown };
	fieldsByTypeName: FieldsByTypeName;
	/**
	 * The arguments as the client sent them, keyed by argument name, so an error about an argument
	 * can describe what the client wrote. Not enumerable, so it stays out of logs and comparisons.
	 */
	readonly argumentSources?: { [argName: string]: ArgumentSource };
}

const isExcludedByDirective = (info: GraphQLResolveInfo, node: SelectionNode) => {
	const skip = getDirectiveValues(GraphQLSkipDirective, node, info.variableValues);
	if (skip?.if === true) return true;

	const include = getDirectiveValues(GraphQLIncludeDirective, node, info.variableValues);
	return include?.if === false;
};

const argumentSourcesFor = (
	info: GraphQLResolveInfo,
	field: GraphQLField<unknown, unknown>,
	node: FieldNode
) => {
	const sources: { [argName: string]: ArgumentSource } = {};

	for (const argumentNode of node.arguments ?? []) {
		const name = argumentNode.name.value;
		const definition = field.args.find((arg) => arg.name === name);
		if (!definition) continue;

		const value = argumentNode.value;
		if (value.kind === Kind.VARIABLE) {
			const variable = info.variableValues.sources[value.name.value];
			sources[name] = {
				node: value,
				type: variable?.signature.type ?? definition.type,
				variableValue: variable?.value,
			};
		} else {
			sources[name] = { node: value, type: definition.type };
		}
	}

	return sources;
};

const addField = (
	info: GraphQLResolveInfo,
	node: FieldNode,
	parentType: GraphQLCompositeType,
	tree: FieldsByTypeName
) => {
	const name = node.name.value;

	// Introspection fields like __typename don't belong in the tree.
	if (name.startsWith('__') && name !== '__id') return;

	// A union has no fields of its own, so only fragments on its members can select any.
	if (isUnionType(parentType)) return;

	const field = parentType.getFields()[name];
	if (!field) return;

	const fieldType = getNamedType(field.type);
	const alias = node.alias?.value ?? name;
	const fieldsOfParent = (tree[parentType.name] ??= {});

	if (!fieldsOfParent[alias]) {
		fieldsOfParent[alias] = {
			name,
			alias,
			args: getArgumentValues(field, node, info.variableValues),
			fieldsByTypeName: isCompositeType(fieldType) ? { [fieldType.name]: {} } : {},
		};
		Object.defineProperty(fieldsOfParent[alias], 'argumentSources', {
			value: argumentSourcesFor(info, field, node),
		});
	}

	if (node.selectionSet && isCompositeType(fieldType)) {
		addSelections(
			info,
			node.selectionSet.selections,
			fieldType,
			fieldsOfParent[alias].fieldsByTypeName
		);
	}
};

const addSelections = (
	info: GraphQLResolveInfo,
	selections: readonly SelectionNode[],
	parentType: GraphQLCompositeType,
	tree: FieldsByTypeName
) => {
	tree[parentType.name] ??= {};

	for (const selection of selections) {
		if (isExcludedByDirective(info, selection)) continue;

		if (selection.kind === 'Field') {
			addField(info, selection, parentType, tree);
			continue;
		}

		let fragment: InlineFragmentNode | FragmentDefinitionNode | undefined =
			selection.kind === 'InlineFragment' ? selection : undefined;
		if (selection.kind === 'FragmentSpread') {
			fragment = info.fragments[selection.name.value];
			if (!fragment) throw new Error(`Unknown fragment "${selection.name.value}".`);
		}
		if (!fragment) continue;

		const fragmentType = fragment.typeCondition
			? info.schema.getType(fragment.typeCondition.name.value)
			: parentType;

		if (fragmentType && isCompositeType(fragmentType)) {
			addSelections(info, fragment.selectionSet.selections, fragmentType, tree);
		}
	}
};

/**
 * Returns the fields selected under the field being resolved, or null if there are none.
 */
export const parseResolveInfo = (info: GraphQLResolveInfo): ResolveTree | null => {
	const tree: FieldsByTypeName = {};
	addSelections(info, info.fieldNodes, info.parentType, tree);

	const [field] = Object.values(tree[info.parentType.name] ?? {});
	return field ?? null;
};
