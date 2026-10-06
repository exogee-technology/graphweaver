import { Group, Modal as MantineModal, type ModalProps as MantineModalProps } from '@mantine/core';
import type { ReactNode } from 'react';

export interface ModalProps extends MantineModalProps {
	/** Rendered below the body, right-aligned. Typically the modal's action buttons. */
	footer?: ReactNode;
}

export const Modal = ({ footer, children, ...props }: ModalProps) => (
	<MantineModal {...props}>
		{children}
		{footer && (
			<Group justify="flex-end" mt="lg">
				{footer}
			</Group>
		)}
	</MantineModal>
);
