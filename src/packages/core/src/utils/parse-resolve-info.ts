// Builds the tree of fields a resolver was asked for, in the shape graphql-parse-resolve-info
// gives, which Graphweaver has exposed as ResolveTree. That package reads variables the way
// graphql 16 stores them, so under graphql 17 it got @include and @skip wrong when their
// condition was a variable. This version asks graphql for directive and argument values.
// Based on graphql-parse-resolve-info by Benjie Gillam (MIT).
import {
	FieldNode,
	FragmentDefinitionNode,
	GraphQLCompositeType,
	GraphQLIncludeDirective,
	GraphQLResolveInfo,
	GraphQLSkipDirective,
	InlineFragmentNode,
	SelectionNode,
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

export interface ResolveTree {
	name: string;
	alias: string;
	args: { [argName: string]: unknown };
	fieldsByTypeName: FieldsByTypeName;
}

const isExcludedByDirective = (info: GraphQLResolveInfo, node: SelectionNode) => {
	const skip = getDirectiveValues(GraphQLSkipDirective, node, info.variableValues);
	if (skip?.if === true) return true;

	const include = getDirectiveValues(GraphQLIncludeDirective, node, info.variableValues);
	return include?.if === false;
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

	fieldsOfParent[alias] ??= {
		name,
		alias,
		args: getArgumentValues(field, node, info.variableValues),
		fieldsByTypeName: isCompositeType(fieldType) ? { [fieldType.name]: {} } : {},
	};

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
