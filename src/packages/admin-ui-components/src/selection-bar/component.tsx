import { Group, Menu } from '@mantine/core';
import { Button } from '@exogee/graphweaver-ui';
import { RowSelectionState } from '@tanstack/react-table';

import { ChevronDownIcon } from '../assets/16-chevron-down.js';
import styles from './styles.module.css';

export interface SelectionBarProps {
	selectedRows: RowSelectionState;
	setSelectedRows: (selectedRows: RowSelectionState) => void;
	handleDelete: () => void;
}

export const SelectionBar = ({
	selectedRows,
	setSelectedRows,
	handleDelete,
}: SelectionBarProps) => {
	const rows = new Set(Object.keys(selectedRows));
	if (rows.size === 0) return null;

	return (
		<div className={styles.selectedRowsContainer}>
			<span>
				{rows.size} row{rows.size > 1 ? 's' : ''} selected
			</span>
			<Group gap="xs">
				<Button variant="default" onClick={() => setSelectedRows({})}>
					Deselect
				</Button>
				<Menu position="top-end">
					<Menu.Target>
						<Button rightSection={<ChevronDownIcon />}>Actions</Button>
					</Menu.Target>
					<Menu.Dropdown>
						<Menu.Item color="red" onClick={handleDelete}>
							Delete selected row{rows.size === 1 ? '' : 's'}
						</Menu.Item>
					</Menu.Dropdown>
				</Menu>
			</Group>
		</div>
	);
};
