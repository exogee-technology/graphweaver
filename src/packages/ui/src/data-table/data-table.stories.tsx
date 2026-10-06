import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ColumnDef, RowSelectionState } from '@tanstack/react-table';
import { useMemo, useState } from 'react';

import { DataTable, type DataTableSort } from './data-table';

interface Album {
	id: string;
	title: string;
	artist: string;
}

const albums: Album[] = Array.from({ length: 30 }, (_, index) => ({
	id: String(index + 1),
	title: `Album ${index + 1}`,
	artist: ['AC/DC', 'Accept', 'Aerosmith'][index % 3],
}));

const columns: ColumnDef<Album, any>[] = [
	{ accessorKey: 'id', header: 'id' },
	{ accessorKey: 'title', header: 'title' },
	{ accessorKey: 'artist', header: 'artist' },
];

const meta = {
	title: 'Data display/DataTable',
	component: DataTable,
	parameters: { layout: 'padded' },
} as Meta<typeof DataTable>;

export default meta;
type Story = StoryObj<typeof DataTable>;

/** Sorting is the caller's job, as it usually happens on the server. Here it's done locally. */
export const Sortable: Story = {
	render: () => {
		const [sort, setSort] = useState<DataTableSort>({ id: 'ASC' });
		const sorted = useMemo(() => {
			const [[field, direction]] = Object.entries(sort);
			return [...albums].sort(
				(a, b) =>
					String(a[field as keyof Album]).localeCompare(
						String(b[field as keyof Album]),
						undefined,
						{
							numeric: true,
						}
					) * (direction === 'ASC' ? 1 : -1)
			);
		}, [sort]);

		return (
			<div style={{ height: 400 }}>
				<DataTable
					data={sorted}
					columns={columns}
					getRowId={(album) => album.id}
					sort={sort}
					onSortChange={setSort}
					onRowClick={(row) => alert(`Clicked ${row.original.title}`)}
				/>
			</div>
		);
	},
};

export const Loading: Story = {
	render: () => (
		<div style={{ height: 200 }}>
			<DataTable data={albums.slice(0, 2)} columns={columns} loading />
		</div>
	),
};

export const WithSelection: Story = {
	render: () => {
		const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
		return (
			<div style={{ height: 400 }}>
				<DataTable
					data={albums}
					columns={columns}
					getRowId={(album) => album.id}
					rowSelection={rowSelection}
					onRowSelectionChange={setRowSelection}
					onRowClick={(row) => row.toggleSelected()}
				/>
			</div>
		);
	},
};
