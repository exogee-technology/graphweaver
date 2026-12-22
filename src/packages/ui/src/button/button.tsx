import {
	Button as MantineButton,
	type ButtonProps as MantineButtonProps,
	type ElementProps,
} from '@mantine/core';

import { useLinkComponent } from '../link-adapter/index.js';

export interface ButtonProps
	extends MantineButtonProps, ElementProps<'button', keyof MantineButtonProps> {
	/** Renders the button as a link, using the router supplied to `GraphweaverUIProvider` if any. */
	href?: string;
	/** Only used with `href`. A value other than `_self` opens the link without the router. */
	target?: string;
	/** Only used with `href`. */
	rel?: string;
}

export const Button = ({ href, target, rel, type = 'button', ...props }: ButtonProps) => {
	const linkComponent = useLinkComponent(target);

	// A disabled link can't be made inert, so it renders as a disabled button instead.
	if (href && !props.disabled) {
		// A navigating button is semantically a link, so render an anchor rather than calling a router imperatively.
		return (
			<MantineButton
				// Link adapters always render an <a>, so type it as one for Mantine's polymorphic props.
				component={linkComponent as 'a'}
				href={href}
				target={target}
				rel={rel}
				{...(props as unknown as ElementProps<'a', keyof MantineButtonProps>)}
			/>
		);
	}

	return <MantineButton type={type} {...props} />;
};
