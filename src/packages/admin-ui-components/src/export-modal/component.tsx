import { QueryOptions } from '@apollo/client';
import { Row } from '@tanstack/react-table';
import { useEffect, useRef, useState } from 'react';
import { csvExportOverrides } from 'virtual:graphweaver-admin-ui-csv-export-overrides';
import { Loader, Stack, Text } from '@mantine/core';
import { Button, Modal, notify } from '@exogee/graphweaver-ui';

import { apolloClient } from '../apollo.js';
import { exportToCSV, Filter, SortEntity, useSchema, useSelectedEntity } from '../utils/index.js';

import { defaultQuery } from './graphql.js';

const DEFAULT_EXPORT_PAGE_SIZE = 200;

export const ExportModal = <TData extends object>({
	closeModal,
	sort,
	filters,
}: {
	closeModal: () => void;
	sort?: SortEntity;
	filters?: Filter;
}) => {
	const { selectedEntity } = useSelectedEntity();
	const { entityByName, entityByType } = useSchema();
	const [displayPageNumber, setDisplayPageNumber] = useState(1);
	const [displayTotalPages, setDisplayTotalPages] = useState<number | undefined>();
	const abortRef = useRef(false);

	if (!selectedEntity) throw new Error('There should always be a selected entity at this point.');

	const csvOverrides = csvExportOverrides[selectedEntity.name];
	const pageSize = selectedEntity.attributes.exportPageSize || DEFAULT_EXPORT_PAGE_SIZE;

	if (csvOverrides?.query && csvOverrides?.queryOptions) {
		throw new Error(
			`Both query and queryOptions were specified for the '${selectedEntity.name}' entity CSV export override options. You can specify query, or queryOptions, but not both.`
		);
	}

	const fetchAll = async () => {
		try {
			let pageNumber = 0;
			let hasNextPage = true;

			let allResults: Row<TData>[] = [];

			while (hasNextPage) {
				if (abortRef.current) return;

				let queryOptions: QueryOptions<any, any> | undefined = await csvOverrides?.queryOptions?.({
					selectedEntity,
					entityByName,
					pageNumber,
					pageSize,
					sort,
					filters,
				});

				queryOptions ??= await defaultQuery({
					selectedEntity,
					entityByName,
					queryOverride: csvOverrides?.query,
					pageNumber,
					pageSize,
					sort,
					filters,
				});

				const { data } = await apolloClient.query(queryOptions);

				if (data && data.result.length > 0) allResults.push(...data.result);

				hasNextPage = data?.result.length === pageSize;
				pageNumber++;
				setDisplayPageNumber(pageNumber);

				if (data?.aggregate?.count) {
					const totalPages = Math.ceil(data.aggregate.count / pageSize);
					setDisplayTotalPages(totalPages);
				}
			}

			if (csvOverrides?.mapResults) {
				allResults = await csvOverrides.mapResults(allResults);
			}

			exportToCSV(selectedEntity, allResults, entityByType);
		} catch (error) {
			console.error(error);
			notify.error(String(error));
		} finally {
			closeModal();
		}
	};

	useEffect(() => {
		void fetchAll();
	}, []);

	return (
		<Modal
			opened
			onClose={() => {}}
			withCloseButton={false}
			closeOnClickOutside={false}
			closeOnEscape={false}
			title={`Export ${selectedEntity.name} to CSV`}
			footer={
				<Button
					variant="default"
					onClick={() => {
						abortRef.current = true;
						closeModal();
					}}
				>
					Cancel
				</Button>
			}
		>
			<Stack align="center">
				<Text>
					Processing page {displayPageNumber}{' '}
					{displayTotalPages && `of ${displayTotalPages} page${displayTotalPages !== 1 ? 's' : ''}`}
				</Text>
				<Text c="dimmed" size="sm">
					(Fetching {pageSize} records per page)
				</Text>
				<Loader data-testid="spinner" />
			</Stack>
		</Modal>
	);
};
