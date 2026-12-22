import { Splitter } from '@mantine/core';

import { UnixNanoTimestamp } from '../utils/timestamp.js';
import { GraphQlViewer } from '../graphql-viewer/index.js';
import { JsonViewer } from '../json-viewer/index.js';
import { SpanView } from './span-view.js';
import { createTreeFromTrace } from '../utils/index.js';

import type { Span } from '../utils/index.js';

import styles from './styles.module.css';

type RecordedRequest = { query?: string; variables?: string | Record<string, unknown> };

/**
 * The GraphQL request the trace's root span recorded, if it recorded one. Traces from requests
 * the server couldn't read an operation out of have none.
 */
const recordedRequest = (body: unknown): RecordedRequest | undefined => {
	if (typeof body !== 'string') return undefined;

	try {
		return JSON.parse(body) as RecordedRequest;
	} catch {
		return undefined;
	}
};

export const TraceViewer = ({ traces }: { traces?: Span[] }) => {
	const spans = traces || [];
	const root = createTreeFromTrace(spans);

	const max = BigInt(spans.at(-1)?.timestamp ?? 0) + BigInt(spans.at(-1)?.duration ?? 0);

	const minTimestamp = UnixNanoTimestamp.fromString(spans[0].timestamp);
	const maxTimestamp = UnixNanoTimestamp.fromString(max.toString());

	const graphql = recordedRequest(root.attributes.body);

	const spanList = (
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
	);

	if (!graphql?.query) return spanList;

	return (
		<Splitter orientation="vertical" lineSize={20} className={styles.splitter}>
			<Splitter.Pane defaultSize={60} max={80}>
				{spanList}
			</Splitter.Pane>
			<Splitter.Pane defaultSize={40} max={80}>
				<Splitter lineSize={20} className={styles.splitter}>
					<Splitter.Pane defaultSize={60}>
						<GraphQlViewer graphql={graphql.query} />
					</Splitter.Pane>
					<Splitter.Pane defaultSize={40} max={80}>
						<JsonViewer text={graphql.variables ?? {}} />
					</Splitter.Pane>
				</Splitter>
			</Splitter.Pane>
		</Splitter>
	);
};
