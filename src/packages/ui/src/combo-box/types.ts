import type { ReactNode } from 'react';

/** `value` can be any type with a stable `String(value)`, e.g. a numeric or string ID. */
export interface ComboBoxOption<V = string> {
	value: V;
	label: string;
}

export interface LoadOptionsArgs {
	/** 1-based page number. */
	page: number;
	search: string;
	/** Aborted when the search changes or the component unmounts. */
	signal: AbortSignal;
}

/** Return an empty array once there are no more pages. */
export type LoadOptions<V = string> = (args: LoadOptionsArgs) => Promise<ComboBoxOption<V>[]>;

interface ComboBoxBaseProps<V> {
	/** Static options, filtered locally as the user types. Ignored when `loadOptions` is set. */
	options?: ComboBoxOption<V>[];
	/** Fetch options from a server, a page at a time, as the user types and scrolls. */
	loadOptions?: LoadOptions<V>;
	/** Let the user type to filter options. Turn off when the server can't search. @default true */
	searchable?: boolean;
	/** @default 300 */
	searchDebounceMs?: number;
	label?: ReactNode;
	description?: ReactNode;
	error?: ReactNode;
	placeholder?: string;
	disabled?: boolean;
	autoFocus?: boolean;
	id?: string;
	nothingFoundMessage?: ReactNode;
	'data-testid'?: string;
}

export interface SingleComboBoxProps<V = string> extends ComboBoxBaseProps<V> {
	multiple?: false;
	value: ComboBoxOption<V> | null;
	onChange: (value: ComboBoxOption<V> | null) => void;
	clearable?: boolean;
}

export interface MultiComboBoxProps<V = string> extends ComboBoxBaseProps<V> {
	multiple: true;
	value: ComboBoxOption<V>[];
	onChange: (value: ComboBoxOption<V>[]) => void;
}

export type ComboBoxProps<V = string> = SingleComboBoxProps<V> | MultiComboBoxProps<V>;
