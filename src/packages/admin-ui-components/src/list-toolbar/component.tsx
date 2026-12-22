import { useParams } from 'wouter';

import { useSchema } from '../utils/index.js';
import { ToolBar } from '../toolbar/index.js';

interface ListToolBarProps {
	count?: number;
	onExportToCSV?: () => void;
}

export const ListToolBar = ({ count, onExportToCSV }: ListToolBarProps) => {
	const { entity } = useParams();
	const { entityByName } = useSchema();

	let subtitle = '';
	if (entity && entityByName(entity)) {
		subtitle = `From ${entityByName(entity).backendDisplayName ?? entityByName(entity).backendId}`;
	}
	if (typeof count === 'number') {
		if (subtitle) subtitle += ' ';
		subtitle += `(${count} row${count === 1 ? '' : 's'})`;
	}

	return (
		<ToolBar
			title={entity ?? 'Unknown Entity'}
			subtitle={subtitle}
			onExportToCSV={() => onExportToCSV?.()}
		/>
	);
};
