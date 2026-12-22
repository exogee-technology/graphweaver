import { Space } from '@mantine/core';
import { Link } from 'wouter';
import { DataSourcesIcon } from '../assets/64-data-sources.js';
import styles from './styles.module.css';

export const MissingEntity = ({ entity }: { entity: string }) => {
	return (
		<div className={styles.wrapper}>
			<DataSourcesIcon className={styles.dataSourceIcon} />
			<Space h={16} />
			<h2 className={styles.heading}>No such entity: {entity}</h2>
			<Space h={10} />
			<Link to="/" className={styles.text}>
				Return to home
			</Link>
		</div>
	);
};
