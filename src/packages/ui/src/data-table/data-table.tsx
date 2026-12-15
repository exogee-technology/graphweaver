import { Loader, Table } from '@mantine/core';
import {
	flexRender,
	getCoreRowModel,
	useReactTable,
	type ColumnDef,
	type ColumnSort,
	type Row,
	type RowSelectionState,
} from '@tanstack/react-table';
import clsx from 'clsx';

import styles from './styles.module.css';

export type SortDirection = 'ASC' | 'DESC';

/** Field name to direction. Only one column is sorted at a time. */
export type DataTableSort = Record<string, SortDirection>;

export interface DataTableProps<T> {
	data: T[];
	columns: ColumnDef<T, any>[];
	getRowId?: (row: T) => string;
	loading?: boolean;
	/** Sorting is done by the caller, e.g. on the server. */
	sort?: DataTableSort;
	onSortChange?: (sort: DataTableSort) => void;
	onRowClick?: (row: Row<T>) => void;
	/** Called when the user scrolls near the bottom, to load the next page. */
	onBottomReached?: () => void;
	rowSelection?: RowSelectionState;
	onRowSelectionChange?: (rowSelection: RowSelectionState) => void;
	'data-testid'?: string;
}

// Start loading the next page about five rows before the end.
const BOTTOM_THRESHOLD_PX = 175;

const SortArrow = ({ direction }: { direction: 'asc' | 'desc' }) => (
	<svg
		className={clsx(styles.sortArrow, direction === 'asc' && styles.ascending)}
		width="16"
		height="16"
		viewBox="0 0 16 16"
		fill="none"
		aria-hidden
	>
		<path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
	</svg>
);

export const DataTable = <T extends object>({
	data,
	columns,
	getRowId,
	loading = false,
	sort,
	onSortChange,
	onRowClick,
	onBottomReached,
	rowSelection,
	onRowSelectionChange,
	'data-testid': testId,
}: DataTableProps<T>) => {
	const sorting: ColumnSort[] = Object.entries(sort ?? {}).map(([id, direction]) => ({
		id,
		desc: direction === 'DESC',
	}));

	const table = useReactTable({
		data,
		columns,
		getRowId,
		manualSorting: true,
		enableRowSelection: true,
		state: { sorting, rowSelection: rowSelection ?? {} },
		onSortingChange: (updater) => {
			const [sorted] = typeof updater === 'function' ? updater(sorting) : updater;
			if (sorted) onSortChange?.({ [sorted.id]: sorted.desc ? 'DESC' : 'ASC' });
		},
		onRowSelectionChange: (updater) => {
			const selected = typeof updater === 'function' ? updater(rowSelection ?? {}) : updater;
			onRowSelectionChange?.(selected);
		},
		getCoreRowModel: getCoreRowModel(),
	});

	const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
		const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
		if (!loading && scrollHeight - scrollTop - clientHeight <= BOTTOM_THRESHOLD_PX) {
			onBottomReached?.();
		}
	};

	return (
		<div className={styles.container} onScroll={handleScroll}>
			<Table
				className={styles.table}
				stickyHeader
				striped="even"
				withRowBorders={false}
				highlightOnHover={!!onRowClick}
				data-testid={testId}
			>
				<Table.Thead>
					{table.getHeaderGroups().map((headerGroup) => (
						<Table.Tr key={headerGroup.id}>
							{headerGroup.headers.map((header) => {
								const sorted = header.column.getIsSorted();
								const canSort = header.column.getCanSort();
								return (
									<Table.Th
										key={header.id}
										className={clsx(canSort && styles.sortable)}
										onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
										aria-sort={
											sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined
										}
									>
										<span className={styles.header}>
											{header.isPlaceholder
												? null
												: flexRender(header.column.columnDef.header, header.getContext())}
											{sorted && <SortArrow direction={sorted} />}
										</span>
									</Table.Th>
								);
							})}
						</Table.Tr>
					))}
				</Table.Thead>
				<Table.Tbody>
					{table.getRowModel().rows.map((row) => (
						<Table.Tr
							key={row.id}
							className={clsx(onRowClick && styles.clickable)}
							onClick={(event) => {
								// Clicking a control in the row, e.g. its selection checkbox, shouldn't also open the row.
								const target = event.target as HTMLElement;
								if (!target.closest('label, input, button, a')) onRowClick?.(row);
							}}
						>
							{row.getVisibleCells().map((cell) => (
								<Table.Td key={cell.id} className={styles.cell}>
									{flexRender(cell.column.columnDef.cell, cell.getContext())}
								</Table.Td>
							))}
						</Table.Tr>
					))}
				</Table.Tbody>
				{/* Only while loading, so the table doesn't end in an empty row. */}
				{loading && (
					<Table.Tfoot>
						<Table.Tr>
							<Table.Th colSpan={table.getVisibleLeafColumns().length} className={styles.footer}>
								<Loader size="sm" data-testid="spinner" />
							</Table.Th>
						</Table.Tr>
					</Table.Tfoot>
				)}
			</Table>
		</div>
	);
};
