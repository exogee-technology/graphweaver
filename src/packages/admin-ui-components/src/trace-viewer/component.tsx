import { Splitter } from '@mantine/core';

import { UnixNanoTimestamp } from '../utils/timestamp';
import { GraphQlViewer } from '../graphql-viewer';
import { JsonViewer } from '../json-viewer';
import { SpanView } from './span-view';
import { createTreeFromTrace } from '../utils';

import type { Span } from '../utils';

import styles from './styles.module.css';

export const TraceViewer = ({ traces }: { traces?: Span[] }) => {
	const spans = traces || [];
	const root = createTreeFromTrace(spans);

	const max = BigInt(spans.at(-1)?.timestamp ?? 0) + BigInt(spans.at(-1)?.duration ?? 0);

	const minTimestamp = UnixNanoTimestamp.fromString(spans[0].timestamp);
	const maxTimestamp = UnixNanoTimestamp.fromString(max.toString());

	const graphql = JSON.parse(String(root.attributes.body)) as { query: string; variables: string };

	return (
		<Splitter orientation="vertical" lineSize={20} className={styles.splitter}>
			<Splitter.Pane defaultSize={60} max={80}>
				<div className={styles.scrollContainer}>
					<div className={styles.spanListContainer}>
						<SpanView
							key={root.spanId}
							span={root}
							minTimestamp={minTimestamp}
							maxTimestamp={maxTimestamp}
						/>
					</div>
				</div>
			</Splitter.Pane>
			<Splitter.Pane defaultSize={40} max={80}>
				<Splitter lineSize={20} className={styles.splitter}>
					<Splitter.Pane defaultSize={60}>
						<GraphQlViewer graphql={graphql.query} />
					</Splitter.Pane>
					<Splitter.Pane defaultSize={40} max={80}>
						<JsonViewer text={graphql.variables} />
					</Splitter.Pane>
				</Splitter>
			</Splitter.Pane>
		</Splitter>
	);
};
