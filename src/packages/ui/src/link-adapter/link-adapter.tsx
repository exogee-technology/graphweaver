import { createContext, useContext, type ComponentType, type ReactNode } from 'react';

export interface LinkComponentProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
	href: string;
	ref?: React.Ref<HTMLAnchorElement>;
}

/**
 * Any component that renders an anchor for client-side navigation, e.g. wouter's or
 * react-router's `Link`. It must forward `ref` and spread the remaining props onto the `<a>`.
 */
export type LinkComponent = ComponentType<LinkComponentProps>;

export interface LinkAdapter {
	linkComponent: LinkComponent | 'a';
}

const LinkAdapterContext = createContext<LinkAdapter>({ linkComponent: 'a' });

export interface LinkAdapterProviderProps {
	linkComponent?: LinkComponent;
	children: ReactNode;
}

export const LinkAdapterProvider = ({ linkComponent, children }: LinkAdapterProviderProps) => (
	<LinkAdapterContext.Provider value={{ linkComponent: linkComponent ?? 'a' }}>
		{children}
	</LinkAdapterContext.Provider>
);

/** Falls back to a plain `<a>` when no router has been provided. */
export const useLinkAdapter = () => useContext(LinkAdapterContext);

/**
 * The component to render a link with. Links that open another browsing context (e.g.
 * `target="_blank"`) use a plain `<a>`, as client-side routers navigate the current page instead.
 */
export const useLinkComponent = (target?: string) => {
	const { linkComponent } = useLinkAdapter();
	return target && target !== '_self' ? 'a' : linkComponent;
};
