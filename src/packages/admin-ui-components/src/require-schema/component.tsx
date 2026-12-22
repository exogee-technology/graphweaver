import { Center, Loader } from '@mantine/core';
import type { ReactNode } from 'react';

import { useSchema } from '../utils/index.js';

export interface RequireSchemaProps {
	children?: ReactNode;
}

export const RequireSchema = ({ children }: RequireSchemaProps) => {
	const { loading, error } = useSchema();

	if (error) return <div>{error.message}</div>;

	// If we're still loading, return the spinner, else, we're ready to go.
	return loading ? (
		<Center h="100%">
			<Loader data-testid="spinner" />
		</Center>
	) : (
		<>{children}</>
	);
};
