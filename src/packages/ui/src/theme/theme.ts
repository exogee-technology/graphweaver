import {
	Button,
	createTheme,
	type CSSVariablesResolver,
	type MantineColorsTuple,
	Input,
	Modal,
	MultiSelect,
	Pill,
	Select,
	TextInput,
} from '@mantine/core';

import clsx from 'clsx';

import classes from './theme.module.css';

// Graphweaver purple. Index 6 is the brand primary (#7038c2) and is used in both colour schemes.
const graphweaverPurple: MantineColorsTuple = [
	'#f4eefc',
	'#e4d8f6',
	'#c8b0ec',
	'#ab86e2',
	'#9363d9',
	'#853af2',
	'#7038c2',
	'#5f2fa6',
	'#4f278a',
	'#3e1f6d',
];

// Mantine derives dark-mode surfaces from this scale:
// 0 = text, 4 = borders, 5 = hover, 6 = inputs/default buttons, 7 = body.
const graphweaverDark: MantineColorsTuple = [
	'#ede8f2',
	'#c9c2d3',
	'#a39bb0',
	'#7c7489',
	'#3b3448',
	'#2a2337',
	'#171221',
	'#100a1c',
	'#0c0815',
	'#07040d',
];

export const graphweaverTheme = createTheme({
	primaryColor: 'graphweaver',
	primaryShade: 6,
	colors: {
		graphweaver: graphweaverPurple,
		dark: graphweaverDark,
	},
	fontFamily: "'Inter', 'Inter var', sans-serif",
	defaultRadius: 6,
	cursorType: 'pointer',
	components: {
		Button: Button.extend({
			// Mantine drops a disabled button's variant from the DOM, so pick the disabled look here.
			classNames: (_theme, props) => ({
				root: clsx(
					classes.button,
					props.disabled &&
						(props.variant ?? 'filled') === 'filled' &&
						!props.color &&
						classes.disabledPrimary
				),
			}),
		}),
		Input: Input.extend({ classNames: { input: classes.input } }),
		Pill: Pill.extend({ classNames: { root: classes.pill } }),
		Modal: Modal.extend({ defaultProps: { centered: true } }),
		Select: Select.extend({ defaultProps: { allowDeselect: false, checkIconPosition: 'right' } }),
		MultiSelect: MultiSelect.extend({ defaultProps: { checkIconPosition: 'right' } }),
		TextInput: TextInput.extend({ defaultProps: { autoComplete: 'off' } }),
	},
});

/**
 * Exposes the Graphweaver design tokens as `--gw-*` CSS variables so custom pages
 * can stay on-brand without reaching into Mantine's variable names.
 */
export const graphweaverCssVariablesResolver: CSSVariablesResolver = (theme) => ({
	variables: {
		'--gw-primary-color': theme.colors.graphweaver[6],
		'--gw-secondary-color': theme.colors.graphweaver[5],
	},
	light: {
		'--gw-body-bg-color': theme.white,
		'--gw-surface-color': theme.colors.gray[0],
		'--gw-border-color': theme.colors.gray[3],
		'--gw-text-color': theme.black,
		'--gw-table-bg-color': theme.white,
		'--gw-table-border-color': theme.colors.gray[3],
		'--gw-table-header-bg-color': theme.colors.gray[1],
		'--gw-table-header-color': theme.colors.gray[7],
		'--gw-table-striped-color': theme.colors.gray[0],
		'--gw-table-hover-color': theme.colors.gray[2],
	},
	dark: {
		'--gw-body-bg-color': theme.colors.dark[7],
		'--gw-surface-color': theme.colors.dark[6],
		'--gw-border-color': 'rgba(237, 232, 242, 0.1)',
		'--gw-text-color': theme.colors.dark[0],
		'--gw-table-bg-color': '#1e1a25',
		'--gw-table-border-color': '#3b3349',
		'--gw-table-header-bg-color': '#271f36',
		'--gw-table-header-color': 'rgba(237, 232, 242, 0.63)',
		'--gw-table-striped-color': '#241e2f',
		'--gw-table-hover-color': '#352d44',
	},
});
