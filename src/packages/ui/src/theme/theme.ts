import {
	createTheme,
	type CSSVariablesResolver,
	type MantineColorsTuple,
	Modal,
	MultiSelect,
	Select,
	TextInput,
} from '@mantine/core';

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
	defaultRadius: 'sm',
	cursorType: 'pointer',
	components: {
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
	},
	dark: {
		'--gw-body-bg-color': theme.colors.dark[7],
		'--gw-surface-color': theme.colors.dark[6],
		'--gw-border-color': 'rgba(237, 232, 242, 0.1)',
		'--gw-text-color': theme.colors.dark[0],
	},
});
