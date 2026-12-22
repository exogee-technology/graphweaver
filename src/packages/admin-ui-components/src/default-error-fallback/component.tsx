import { useState } from 'react';
import { Link } from 'wouter';
import type { FallbackProps } from 'react-error-boundary';
import { Space } from '@mantine/core';
import { Button } from '@exogee/graphweaver-ui';

import { GraphweaverLogo, StarField } from '../index.js';
import { ErrorIcon } from '../assets/index.js';
import styles from './styles.module.css';

const originalButtonText = 'Copy Error Information to Clipboard';

export const DefaultErrorFallback = ({ error }: FallbackProps) => {
	const [showingCopied, setShowingCopied] = useState(false);

	// Ensure we log the error to the console so the developer can see it.
	console.error(error);

	return (
		<>
			<StarField className={styles.starField} />
			<div className={styles.wrapper}>
				<div className={styles.errorBox}>
					<Space h={20} />

					<Link to="/" className={styles.logoWrapper}>
						<GraphweaverLogo width="52" />
					</Link>

					<Space h={30} />

					<div className={styles.headerRow}>
						<ErrorIcon />
						<h2>Unhandled Error</h2>
						<ErrorIcon />
					</div>
					<Space h={10} />
					<p>
						An error was generated while trying to show this page which has been logged to the
						console.
					</p>
					<Space h={10} />
					<p>
						If you are not a developer, please contact the person or company that set Graphweaver up
						for you and tell them about this error.
					</p>
					<Space h={10} />
					<p>
						If you are a developer, this is likely a problem in a custom field or page. It could
						also be a problem in Graphweaver itself. If you believe this is a Graphweaver bug,
						please{' '}
						<a
							href="https://github.com/exogee-technology/graphweaver/issues/new/choose"
							target="_blank"
						>
							open a GitHub issue.
						</a>
					</p>
					<Space h={40} />
					<Button
						onClick={() => {
							void navigator.clipboard.writeText(
								JSON.stringify(error, Object.getOwnPropertyNames(error), 4)
							);
							setShowingCopied(true);
							setTimeout(() => setShowingCopied(false), 2000);
						}}
						className={styles.copyErrorInfoButton}
					>
						{showingCopied ? 'Copied!' : originalButtonText}
					</Button>
					<Space h={20} />
				</div>
				<Space h={30} />

				<div className={styles.footer}>
					<div className={styles.footerText}>
						Powered by{' '}
						<a href="https://graphweaver.com/" target="_blank">
							Graphweaver
						</a>
					</div>
				</div>
			</div>
		</>
	);
};
