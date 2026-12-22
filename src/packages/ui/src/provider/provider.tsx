import {
	MantineProvider,
	mergeThemeOverrides,
	type MantineColorScheme,
	type MantineThemeOverride,
} from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import type { ReactNode } from 'react';

import { LinkAdapterProvider, type LinkComponent } from '../link-adapter/index.js';
import { graphweaverCssVariablesResolver, graphweaverTheme } from '../theme/index.js';

export interface GraphweaverUIProviderProps {
	children: ReactNode;
	/** Merged over the Graphweaver theme. */
	theme?: MantineThemeOverride;
	/** @default 'dark' */
	defaultColorScheme?: MantineColorScheme;
	/** Router link used by `Link` and `Button` with `href`. Defaults to a plain `<a>`. */
	linkComponent?: LinkComponent;
	/** Render the notifications outlet used by `notify`. @default true */
	withNotifications?: boolean;
}

/**
 * The only provider Graphweaver UI components need. It holds no Graphweaver data, so it is
 * safe to use in any React app.
 */
export const GraphweaverUIProvider = ({
	children,
	theme,
	defaultColorScheme = 'dark',
	linkComponent,
	withNotifications = true,
}: GraphweaverUIProviderProps) => (
	<MantineProvider
		theme={theme ? mergeThemeOverrides(graphweaverTheme, theme) : graphweaverTheme}
		cssVariablesResolver={graphweaverCssVariablesResolver}
		defaultColorScheme={defaultColorScheme}
	>
		<LinkAdapterProvider linkComponent={linkComponent}>
			{withNotifications && <Notifications position="bottom-right" />}
			{children}
		</LinkAdapterProvider>
	</MantineProvider>
);
