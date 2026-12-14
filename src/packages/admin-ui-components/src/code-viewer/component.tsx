import {
	CodeHighlight,
	CodeHighlightAdapterProvider,
	createHighlightJsAdapter,
} from '@mantine/code-highlight';
import clsx from 'clsx';
import hljs from 'highlight.js/lib/core';
import graphql from 'highlight.js/lib/languages/graphql';
import json from 'highlight.js/lib/languages/json';
import typescript from 'highlight.js/lib/languages/typescript';

import styles from './styles.module.css';

// Only register the languages we show, so the rest of highlight.js stays out of the bundle.
hljs.registerLanguage('graphql', graphql);
hljs.registerLanguage('json', json);
hljs.registerLanguage('typescript', typescript);

const adapter = createHighlightJsAdapter(hljs);

export interface CodeViewerProps {
	code: string;
	language: 'graphql' | 'json' | 'typescript';
	/** Stretch to fill the parent's height, scrolling the code inside it. */
	fill?: boolean;
}

export const CodeViewer = ({ code, language, fill }: CodeViewerProps) => (
	<CodeHighlightAdapterProvider adapter={adapter}>
		<CodeHighlight
			code={code}
			language={language}
			withLineNumbers
			withFirstLineIndentation
			background="#14111a"
			className={clsx(styles.codeViewer, fill && styles.fill)}
		/>
	</CodeHighlightAdapterProvider>
);
