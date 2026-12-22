import { EditorProvider } from '@tiptap/react';
import type { MarkdownStorage } from 'tiptap-markdown';
import { useField } from 'formik';
import { EntityField } from '../../../utils/index.js';
import { MenuBar } from './menu-bar/index.js';
import { Props as MenuBarProps } from './menu-bar/utils.js';
import { getExtensions } from './utils.js';
import styles from './styles.module.css';

interface Props {
	field: EntityField;
	isReadOnly: boolean;
	options: MenuBarProps['options'];
	asMarkdown?: boolean;
}

export const RichTextField = (props: Props) => {
	const { field, isReadOnly, options, asMarkdown } = props;
	const [, meta, { setValue }] = useField<string>({ name: field.name });
	const content = meta.value;

	return (
		<div className={styles.richText}>
			<EditorProvider
				extensions={getExtensions({ asMarkdown })}
				content={content}
				slotBefore={isReadOnly ? undefined : <MenuBar options={options} />}
				onUpdate={(props) => {
					void setValue(
						asMarkdown
							? (
									props.editor.storage as unknown as { markdown: MarkdownStorage }
								).markdown.getMarkdown()
							: props.editor.getHTML()
					);
				}}
				editable={!isReadOnly}
				editorContainerProps={{
					className: styles.editorContainer,
				}}
				editorProps={{
					attributes: {
						class: styles.editor,
					},
				}}
			/>
		</div>
	);
};
