import {
	GraphQLInputObjectType,
	GraphQLInputType,
	GraphQLList,
	GraphQLNonNull,
	GraphQLNullableInputType,
	Kind,
	isInputObjectType,
	isListType,
	isNonNullType,
	validateInputLiteral,
	validateInputValue,
} from 'graphql';
import type { ArgumentSource } from '@exogee/graphweaver';

// Copies an input type, and every input type it reaches, with one field left out of the named types.
const withoutField = (
	type: GraphQLInputType,
	typeNames: ReadonlySet<string>,
	fieldName: string
) => {
	const copies = new Map<string, GraphQLInputObjectType>();

	const copy = (type: GraphQLInputType): GraphQLInputType => {
		if (isNonNullType(type)) {
			return new GraphQLNonNull(copy(type.ofType) as GraphQLNullableInputType);
		}
		if (isListType(type)) return new GraphQLList(copy(type.ofType as GraphQLInputType));
		if (!isInputObjectType(type)) return type;

		let typeCopy = copies.get(type.name);
		if (!typeCopy) {
			const config = type.toConfig();
			const hidesField = typeNames.has(type.name);
			typeCopy = new GraphQLInputObjectType({
				...config,
				fields: () =>
					Object.fromEntries(
						Object.entries(config.fields)
							.filter(([name]) => !(hidesField && name === fieldName))
							.map(([name, field]) => [name, { ...field, type: copy(field.type) }])
					),
			});
			copies.set(type.name, typeCopy);
		}
		return typeCopy;
	};

	return copy(type);
};

// graphql's own formatting of a path within a variable, which it doesn't export.
const printPath = (path: ReadonlyArray<string | number>) =>
	path.length
		? ` at ${path.map((key) => (typeof key === 'number' ? `[${key}]` : `.${key}`)).join('')}`
		: '';

/**
 * Returns the error graphql would give the client for an argument if a field didn't exist on the
 * named input types, by checking what the client sent against a copy of those types without it.
 * Undefined when the field isn't in what the client sent, for example when a hook added it.
 */
export const unknownInputFieldError = (
	argument: ArgumentSource,
	typeNames: ReadonlySet<string>,
	fieldName: string
): { message: string; fromVariable: boolean } | undefined => {
	const type = withoutField(argument.type, typeNames, fieldName);
	const messages: string[] = [];

	const fromVariable = argument.node.kind === Kind.VARIABLE;
	if (argument.node.kind === Kind.VARIABLE) {
		const variable = argument.node.name.value;
		validateInputValue(argument.variableValue, type, (error, path) => {
			messages.push(
				`Variable "$${variable}" has invalid value${printPath(path)}: ${error.message}`
			);
		});
	} else {
		validateInputLiteral(argument.node, type, (error) => messages.push(error.message));
	}

	const message = messages.find((message) => message.includes(`unknown field "${fieldName}"`));
	return message ? { message, fromVariable } : undefined;
};
