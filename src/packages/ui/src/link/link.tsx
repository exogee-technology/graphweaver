import { Anchor, type AnchorProps, type ElementProps } from '@mantine/core';

import { useLinkComponent } from '../link-adapter/index.js';

export interface LinkProps extends AnchorProps, ElementProps<'a', keyof AnchorProps> {
	href: string;
}

/**
 * A styled anchor that navigates with the router supplied to `GraphweaverUIProvider`, if any.
 * Links with a `target` other than `_self` open without the router.
 */
export const Link = (props: LinkProps) => {
	const linkComponent = useLinkComponent(props.target);
	// Link adapters always render an <a>, so type it as one for Mantine's polymorphic props.
	return <Anchor component={linkComponent as 'a'} {...props} />;
};
