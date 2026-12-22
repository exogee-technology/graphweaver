import { CodeViewer } from '../code-viewer/index.js';

export const JsonViewer = ({ text }: { text: string | Record<string, unknown> }) => (
	<CodeViewer
		code={typeof text === 'string' ? text : JSON.stringify(text, null, 2)}
		language="json"
		fill
	/>
);
