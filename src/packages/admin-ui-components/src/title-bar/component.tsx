import { Group } from '@mantine/core';
import { Button } from '@exogee/graphweaver-ui';
import { useSearchParams } from 'wouter';

import { OpenExternalIcon } from '../assets/16-open-external.js';
import { decodeSearchParams, routeFor, useSelectedEntity } from '../utils/index.js';
import styles from './styles.module.css';

interface Props {
	title: string;
	subtitle: string;
	onExportToCSV?: () => void;
}

export const TitleBar = ({ title, subtitle, onExportToCSV }: Props) => {
	const [search] = useSearchParams();
	const { filters, sort } = decodeSearchParams(search);
	const { selectedEntity } = useSelectedEntity();

	if (!selectedEntity) throw new Error('There should always be a selected entity at this point.');

	return (
		<div className={styles.toolBarWrapper}>
			<div className={styles.titleWrapper}>
				<h1 className={styles.title}>{title}</h1>
				<p className="subtext">{subtitle}</p>
			</div>

			<Group className={styles.toolsWrapper} gap="sm" wrap="nowrap">
				{/* Open in a new window, except inside an iframe where we can't, so we navigate in place. */}
				<Button
					href="/playground"
					target={window.self === window.top ? '_blank' : undefined}
					rel="noopener noreferrer"
					rightSection={<OpenExternalIcon />}
				>
					Open Playground
				</Button>

				{onExportToCSV && <Button onClick={onExportToCSV}>Export to CSV</Button>}

				<Button
					href={routeFor({
						entity: selectedEntity,
						id: 'graphweaver-admin-new-entity',
						sort,
						filters,
					})}
					disabled={selectedEntity.attributes.isReadOnly}
				>
					Create New {selectedEntity.name}
				</Button>
			</Group>
		</div>
	);
};
