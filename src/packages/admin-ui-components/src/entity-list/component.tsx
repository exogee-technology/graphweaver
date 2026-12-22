import { useMutation, useQuery } from '@apollo/client';
import { addStabilizationToFilter } from '@exogee/graphweaver-apollo-client';
import { Row, RowSelectionState } from '@tanstack/react-table';
import { useMemo, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'wouter';
import { Button, DataTable, Modal, notify, type DataTableSort } from '@exogee/graphweaver-ui';

import { generateDeleteManyEntitiesMutation } from '../documents/detail-panel.js';
import { ErrorView } from '../error-view/index.js';
import { Header } from '../header/index.js';
import { ListToolBar } from '../list-toolbar/index.js';
import { SelectionBar } from '../selection-bar/index.js';
import {
	SortEntity,
	decodeSearchParams,
	getOrderByQuery,
	routeFor,
	useSchema,
} from '../utils/index.js';
import { convertEntityToColumns } from './columns.js';
import { QueryResponse, queryForEntityPage } from '../documents/entity-list.js';

import { ExportModal } from '../export-modal/index.js';
import styles from './styles.module.css';

/** How many rows we fetch per page of an entity list. */
export const PAGE_SIZE = 50;

export const EntityList = <TData extends Record<string, unknown>>({
	children,
}: {
	children: React.ReactNode;
}) => {
	const { entity: entityName, id } = useParams();
	if (!entityName) throw new Error('There should always be an entity at this point.');

	const [, setLocation] = useLocation();
	const { entityByName, entityByType } = useSchema();
	const [search] = useSearchParams();
	const { sort: sorting, filters } = decodeSearchParams(search);
	const entity = entityByName(entityName);
	const [selectedRows, setSelectedRows] = useState<RowSelectionState>({});
	const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
	const [showExportModal, setShowExportModal] = useState(false);
	const [deleteEntities] = useMutation(generateDeleteManyEntitiesMutation(entity));
	const {
		fields,
		defaultSort,
		primaryKeyField,
		defaultFilter,
		fieldForDetailPanelNavigationId,
		excludeFromTracing,
		supportsPseudoCursorPagination,
	} = entity;
	const columns = useMemo(
		() => convertEntityToColumns<TData>(entity, entityByType),
		[fields, entityByType]
	);

	const sort = getOrderByQuery({ sort: sorting, defaultSort, primaryKeyField });
	const filter = filters ?? defaultFilter ?? {};

	const variables = {
		pagination: {
			offset: 0,
			limit: PAGE_SIZE,
			orderBy: sort,
		},
		detailFilter: filter,
		countFilter: filter,
	};

	const { data, loading, error, fetchMore } = useQuery<QueryResponse<TData>>(
		queryForEntityPage(entityName, entityByName),
		{
			variables,
			notifyOnNetworkStatusChange: true,
			fetchPolicy: 'network-only',
			...(excludeFromTracing
				? { context: { headers: { ['x-graphweaver-suppress-tracing']: `true` } } }
				: {}),
		}
	);

	if (error) {
		console.error(error);
		return <ErrorView message={error.message} />;
	}
	if (!loading && !data) {
		console.error('Error! Unable to load entity, both loading and data are falsey.');
		return <ErrorView message="Error! Unable to load entity." />;
	}

	const handleRowClick = <T extends Record<string, unknown>>(row: Row<T>) => {
		setLocation(
			routeFor({
				entity,
				filters,
				sort: sorting,
				id: row.original[fieldForDetailPanelNavigationId as keyof T] as string,
			})
		);
	};

	const handleSortClick = (newSort: SortEntity) => {
		setLocation(
			routeFor({
				entity,
				filters,
				sort: newSort,
				id,
			})
		);
	};

	const handleFetchNextPage = () => {
		const lastElement = data?.result?.[data.result.length - 1];

		let detailFilter = variables.detailFilter ?? {};
		let offset = 0;
		const sortedByPrimaryKeyOnly =
			Object.keys(sort).length === 1 && Object.keys(sort)[0] === entity.primaryKeyField;
		if (supportsPseudoCursorPagination && sortedByPrimaryKeyOnly) {
			// We don't yet have a way to define sort order, so for now we
			// can only page this way in this case.
			detailFilter = addStabilizationToFilter(detailFilter, sort, lastElement);
		} else {
			const nextPage = Math.ceil((data?.result.length ?? 0) / PAGE_SIZE);
			offset = nextPage * PAGE_SIZE;
		}

		void fetchMore({
			variables: {
				...variables,
				pagination: {
					...variables.pagination,
					offset,
				},
				detailFilter,
				countFilter: variables.countFilter,
			},
		});
	};

	const handleSelectedRowsChange = (selectedRows: RowSelectionState) => {
		setSelectedRows(selectedRows);
	};

	const handleDelete = () => {
		setShowDeleteConfirmation(true);
	};

	const handleDeleteEntities = () => {
		const ids = Object.keys(selectedRows);

		const result = deleteEntities({
			variables: { ids },
			refetchQueries: [`${entity.plural}List`],
		});
		setSelectedRows({});
		setShowDeleteConfirmation(false);
		result
			.then(() => {
				notify.success(`Row${ids.length === 1 ? '' : 's'} deleted`, { title: 'Success' });
			})
			.catch((e) => {
				console.error(e);
				notify.error('An error occurred while deleting rows');
			});
	};

	const handleShowExportModal = () => {
		setShowExportModal(true);
	};

	return (
		<div className={styles.wrapper}>
			<Header>
				<ListToolBar count={data?.aggregate?.count} onExportToCSV={handleShowExportModal} />
			</Header>
			<DataTable
				data-testid="table"
				loading={loading}
				data={data?.result ?? []}
				columns={columns}
				getRowId={(row) => String(row[primaryKeyField])}
				sort={sort}
				onSortChange={(newSort: DataTableSort) => handleSortClick(newSort as SortEntity)}
				onRowClick={handleRowClick}
				onBottomReached={handleFetchNextPage}
				rowSelection={selectedRows}
				onRowSelectionChange={handleSelectedRowsChange}
			/>
			<Modal
				opened={showDeleteConfirmation}
				onClose={() => setShowDeleteConfirmation(false)}
				withCloseButton={false}
				title={`Delete ${Object.keys(selectedRows).length} row${Object.keys(selectedRows).length > 1 ? 's' : ''}`}
				footer={
					<>
						<Button variant="default" onClick={() => setShowDeleteConfirmation(false)}>
							Cancel
						</Button>
						<Button color="red" onClick={handleDeleteEntities}>
							Delete
						</Button>
					</>
				}
			>
				<p>Are you sure you want to delete these rows?</p>
				<p>This action cannot be undone.</p>
			</Modal>

			{Object.keys(selectedRows).length > 0 && (
				<SelectionBar
					selectedRows={selectedRows}
					setSelectedRows={handleSelectedRowsChange}
					handleDelete={handleDelete}
				/>
			)}

			{showExportModal && (
				<ExportModal closeModal={() => setShowExportModal(false)} sort={sort} filters={filters} />
			)}
			{children}
		</div>
	);
};
