# React and Mantine

The Admin UI uses your project's React and Mantine instead of installing its own. They're peer dependencies of `@exogee/graphweaver-admin-ui`, so any version in these ranges works:

| Package                                                                                                  | Range     |
| -------------------------------------------------------------------------------------------------------- | --------- |
| `react`, `react-dom`                                                                                     | `^19.2.0` |
| `@mantine/core`, `@mantine/hooks`, `@mantine/dates`, `@mantine/notifications`, `@mantine/code-highlight` | `^9.7.0`  |
| `dayjs`                                                                                                  | `^1.11.0` |
| `formik`                                                                                                 | `^2.4.6`  |

You no longer need to keep your React version in step with each Graphweaver release.

## What to do

- **No custom pages or fields:** nothing. pnpm and npm install the peers for you.
- **Custom pages or fields:** list `react` and `react-dom` in your `package.json`, at the same version as each other.
- **Using Mantine directly:** list all five `@mantine/*` packages at the same version. Mantine's packages only work with their exact counterparts, so if you list just `@mantine/core`, the others can be installed at a newer version that doesn't match it.
