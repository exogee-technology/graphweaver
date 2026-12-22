import { CloseButton, Combobox, Group, Input, NumberInput, Popover, Text } from '@mantine/core';
import { Button } from '@exogee/graphweaver-ui';
import { useState } from 'react';

import { Filter } from '../../utils/index.js';
import { getNumberOrUndefined, isDefined } from './utils.js';

interface Props {
	fieldName: string;
	entity: string; // Unused but defined for a consistent API
	onChange?: (fieldName: string, newFilter: Filter) => void;
	filter?: Filter;
}

export const NumericRangeFilter = ({ fieldName, onChange, filter }: Props) => {
	const startKey = `${fieldName}_gte`;
	const endKey = `${fieldName}_lte`;
	const from = getNumberOrUndefined(filter?.[startKey] ?? filter?.[fieldName]);
	const to = getNumberOrUndefined(filter?.[endKey]);
	const hasValue = isDefined(from) || isDefined(to);
	const [opened, setOpened] = useState(false);

	// Take both ends explicitly: one may have just changed and not yet come back through `filter`.
	const handleOnChange = (from: unknown, to: unknown) => {
		onChange?.(fieldName, {
			[startKey]: getNumberOrUndefined(from),
			[endKey]: getNumberOrUndefined(to),
			[fieldName]: undefined,
		});
	};

	const clear = () => {
		handleOnChange(undefined, undefined);
		setOpened(false);
	};

	const displayText = () => {
		if (isDefined(from) && isDefined(to)) return `${from} - ${to}`;
		if (isDefined(from)) return `>= ${from}`;
		return `<= ${to}`;
	};

	return (
		<Popover opened={opened} onChange={setOpened} position="bottom-start" shadow="md">
			<Popover.Target>
				<Input
					component="button"
					type="button"
					pointer
					onClick={() => setOpened((isOpen) => !isOpen)}
					data-testid={`${fieldName}-filter`}
					rightSection={
						hasValue ? (
							<CloseButton
								size="sm"
								aria-label={`Clear ${fieldName} filter`}
								onClick={(event) => {
									event.stopPropagation();
									clear();
								}}
							/>
						) : (
							<Combobox.Chevron />
						)
					}
					rightSectionPointerEvents={hasValue ? 'all' : 'none'}
				>
					{hasValue ? displayText() : <Input.Placeholder>{fieldName}</Input.Placeholder>}
				</Input>
			</Popover.Target>
			<Popover.Dropdown>
				<Group gap="xs" wrap="nowrap">
					<NumberInput
						aria-label="From"
						placeholder="From"
						w={110}
						value={from ?? ''}
						onChange={(value) => handleOnChange(value, to)}
					/>
					<Text c="dimmed">-</Text>
					<NumberInput
						aria-label="To"
						placeholder="To"
						w={110}
						value={to ?? ''}
						onChange={(value) => handleOnChange(from, value)}
					/>
				</Group>
				<Group justify="flex-end" gap="xs" mt="sm">
					<Button variant="default" onClick={clear}>
						Clear
					</Button>
					<Button onClick={() => setOpened(false)}>Done</Button>
				</Group>
			</Popover.Dropdown>
		</Popover>
	);
};
