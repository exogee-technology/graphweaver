import {
	CheckIcon,
	Combobox,
	Group,
	InputBase,
	Loader,
	Pill,
	PillsInput,
	ScrollArea,
	useCombobox,
} from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { useMemo, useRef, useState } from 'react';

import styles from './styles.module.css';
import type { ComboBoxOption, ComboBoxProps } from './types.js';
import { useRemoteOptions } from './use-remote-options.js';

const filterOptions = <V,>(options: ComboBoxOption<V>[], search: string) => {
	const term = search.trim().toLowerCase();
	if (!term) return options;
	return options.filter((option) => option.label.toLowerCase().includes(term));
};

// Mantine identifies options by string, so values of any type are keyed by their string form.
const keyOf = <V,>(option: ComboBoxOption<V>) => String(option.value);

/**
 * A searchable single or multi select. Give it `options` for a fixed list, or `loadOptions` to
 * fetch from a server page by page.
 */
export const ComboBox = <V = string,>(props: ComboBoxProps<V>) => {
	const {
		options: staticOptions = [],
		loadOptions,
		searchable = true,
		searchDebounceMs = 300,
		label,
		description,
		error,
		placeholder,
		disabled,
		autoFocus,
		id,
		nothingFoundMessage = 'Nothing found',
		'data-testid': testId,
	} = props;

	const combobox = useCombobox({
		onDropdownClose: () => {
			combobox.resetSelectedOption();
			setSearch('');
		},
	});

	const [search, setSearch] = useState('');

	// Focus opens the list, except for the autofocus a form gives its first field as it opens: that
	// would cover the fields below before the user has done anything.
	const skipNextFocusOpen = useRef(!!autoFocus);
	const handleFocus = () => {
		if (skipNextFocusOpen.current) {
			skipNextFocusOpen.current = false;
			return;
		}
		combobox.openDropdown();
	};
	const [debouncedSearch] = useDebouncedValue(search, searchDebounceMs);
	const remote = useRemoteOptions(loadOptions, debouncedSearch, combobox.dropdownOpened);

	const selected = useMemo(
		() => (props.multiple ? props.value : props.value ? [props.value] : []),
		[props.multiple, props.value]
	);
	const selectedKeys = useMemo(() => new Set(selected.map(keyOf)), [selected]);
	const available = loadOptions ? remote.options : filterOptions(staticOptions, search);

	const handleOptionSubmit = (key: string) => {
		const option = [...available, ...selected].find((candidate) => keyOf(candidate) === key);
		if (!option) return;

		if (props.multiple) {
			props.onChange(
				selectedKeys.has(key)
					? props.value.filter((item) => keyOf(item) !== key)
					: [...props.value, option]
			);
			setSearch('');
		} else {
			props.onChange(option);
			combobox.closeDropdown();
		}
	};

	const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
		setSearch(event.currentTarget.value);
		combobox.openDropdown();
		combobox.updateSelectedOptionIndex();
	};

	const showClearButton = !props.multiple && props.clearable && !!props.value && !disabled;
	const rightSection = remote.loading ? (
		<Loader size={16} />
	) : showClearButton ? (
		<Combobox.ClearButton onClear={() => !props.multiple && props.onChange(null)} />
	) : (
		<Combobox.Chevron />
	);

	const dropdown = (
		<Combobox.Dropdown>
			<Combobox.Options>
				<ScrollArea.Autosize mah={240} type="scroll" onBottomReached={remote.loadMore}>
					{available.map((option) => (
						<Combobox.Option
							value={keyOf(option)}
							key={keyOf(option)}
							active={selectedKeys.has(keyOf(option))}
						>
							<Group gap="xs" wrap="nowrap">
								{selectedKeys.has(keyOf(option)) && <CheckIcon size={12} />}
								<span className={styles.optionLabel}>{option.label}</span>
							</Group>
						</Combobox.Option>
					))}
					{available.length === 0 && !remote.loading && (
						<Combobox.Empty>
							{remote.error ? 'Could not load options' : nothingFoundMessage}
						</Combobox.Empty>
					)}
				</ScrollArea.Autosize>
			</Combobox.Options>
		</Combobox.Dropdown>
	);

	if (props.multiple) {
		return (
			<Combobox store={combobox} onOptionSubmit={handleOptionSubmit}>
				<Combobox.DropdownTarget>
					<PillsInput
						label={label}
						description={description}
						error={error}
						disabled={disabled}
						rightSection={rightSection}
						rightSectionPointerEvents="none"
						onClick={() => combobox.openDropdown()}
						wrapperProps={{ 'data-testid': testId }}
					>
						<Pill.Group>
							{props.value.map((option) => (
								<Pill
									key={keyOf(option)}
									withRemoveButton={!disabled}
									onRemove={() => handleOptionSubmit(keyOf(option))}
								>
									{option.label}
								</Pill>
							))}
							<Combobox.EventsTarget withExpandedAttribute>
								<PillsInput.Field
									id={id}
									autoFocus={autoFocus}
									readOnly={!searchable}
									pointer={!searchable}
									value={search}
									placeholder={props.value.length === 0 ? placeholder : undefined}
									onFocus={handleFocus}
									onBlur={() => combobox.closeDropdown()}
									onChange={handleSearchChange}
									onKeyDown={(event) => {
										if (
											event.key === 'Backspace' &&
											search.length === 0 &&
											props.value.length > 0
										) {
											event.preventDefault();
											props.onChange(props.value.slice(0, -1));
										}
									}}
								/>
							</Combobox.EventsTarget>
						</Pill.Group>
					</PillsInput>
				</Combobox.DropdownTarget>
				{dropdown}
			</Combobox>
		);
	}

	return (
		<Combobox store={combobox} onOptionSubmit={handleOptionSubmit}>
			<Combobox.Target withExpandedAttribute>
				<InputBase
					id={id}
					label={label}
					description={description}
					error={error}
					disabled={disabled}
					autoFocus={autoFocus}
					readOnly={!searchable}
					pointer={!searchable}
					placeholder={placeholder}
					// While open the input is a search box; while closed it shows the selection.
					value={combobox.dropdownOpened && searchable ? search : (props.value?.label ?? '')}
					rightSection={rightSection}
					rightSectionPointerEvents={showClearButton && !remote.loading ? 'all' : 'none'}
					onClick={() => combobox.openDropdown()}
					onFocus={handleFocus}
					onBlur={() => combobox.closeDropdown()}
					onChange={handleSearchChange}
					wrapperProps={{ 'data-testid': testId }}
				/>
			</Combobox.Target>
			{dropdown}
		</Combobox>
	);
};
