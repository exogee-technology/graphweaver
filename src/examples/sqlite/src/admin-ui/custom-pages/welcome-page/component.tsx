import { Space } from '@mantine/core';
import { Button } from '@exogee/graphweaver-ui';
import { Arrow, WelcomePage as WelcomePageLayout } from '@exogee/graphweaver-admin-ui-components';
import styles from './styles.module.css';

export const WelcomePage = () => (
	<WelcomePageLayout skipPath="/Album">
		<Space h={30} />
		<h2 className={styles.heading}>SQLite Example</h2>
		<Space h={30} />
		<p>
			This example shows how to query an SQLite database with Graphweaver and how to use our OTEL
			compatible tracing framework. The database here is{' '}
			<a href="https://github.com/lerocha/chinook-database">Chinook</a> with the tracing table
			added.
		</p>
		<Space h={10} />
		<p>
			If you're stuck,{' '}
			<a
				href="https://join.slack.com/t/graphweaver/shared_invite/zt-2hxeb04d3-reNTqeVUAWy2YVXWscWRaw"
				target="_blank"
				rel="noopener noreferrer"
			>
				reach out to us on Slack.
			</a>{' '}
			We're here to help!
		</p>
		<Space h={30} />
		<Button
			className={styles.button}
			href="/Album"
			justify="space-between"
			rightSection={<Arrow className={styles.arrow} />}
		>
			Get started!
		</Button>
	</WelcomePageLayout>
);
