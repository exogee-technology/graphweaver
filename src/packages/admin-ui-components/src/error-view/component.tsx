import { Space } from '@mantine/core';
import { Button } from '@exogee/graphweaver-ui';

import { RequestIcon } from '../assets/request.js';
import styles from './styles.module.css';

export const ErrorView = ({ message }: { message: string }) => {
	return (
		<div className={styles.wrapper}>
			<RequestIcon />
			<h2 className={styles.title}>Request Error</h2>
			<span className={styles.text}>{message}</span>
			<Button href="/">Return to home</Button>
			<Space h={80} />
		</div>
	);
};
