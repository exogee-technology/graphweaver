# @exogee/graphweaver-ui

Standalone React components for Graphweaver, built on [Mantine](https://mantine.dev). They work in any React 19.2+ app: you don't need Apollo, a router or a Graphweaver backend.

> Status: a spike for Graphweaver v3, which currently includes Button, Link, ComboBox, DatePicker, Modal and `notify`.

## Install

```sh
pnpm add @exogee/graphweaver-ui @mantine/core @mantine/hooks @mantine/dates @mantine/notifications dayjs
```

## Use

Import the styles once, then wrap your app in `GraphweaverUIProvider`:

```tsx
import '@mantine/core/styles.layer.css';
import '@mantine/dates/styles.layer.css';
import '@mantine/notifications/styles.layer.css';
import '@exogee/graphweaver-ui/styles.css';

import { Button, GraphweaverUIProvider, notify } from '@exogee/graphweaver-ui';

export const App = () => (
	<GraphweaverUIProvider>
		<Button onClick={() => notify.success('Saved')}>Save</Button>
	</GraphweaverUIProvider>
);
```

To make `Link` and `Button href` navigate client-side, pass your router's link component:

```tsx
import { Link } from 'wouter';

<GraphweaverUIProvider linkComponent={Link}>…</GraphweaverUIProvider>;
```

Without one, they render a plain `<a href>`.

### Already using Mantine?

Keep your own `MantineProvider` and pass it our theme:

```tsx
import { graphweaverCssVariablesResolver, graphweaverTheme } from '@exogee/graphweaver-ui';

<MantineProvider theme={graphweaverTheme} cssVariablesResolver={graphweaverCssVariablesResolver}>
	<Notifications />…
</MantineProvider>;
```

## Develop

- `pnpm build` builds `lib/` (ES modules plus `styles.css`) and the type declarations.
- `pnpm storybook` runs Storybook on port 6007.
- `../ui-standalone-fixture` is a plain Vite app that uses the built package. Its build fails if anything pulls in `@apollo/client`, `wouter`, `formik`, `graphql` or `virtual:*` modules.
