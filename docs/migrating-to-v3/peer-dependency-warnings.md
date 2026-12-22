# Peer dependency warnings

Graphweaver v3 uses Apollo Server 6 and graphql 17. A few of the packages it depends on work with them but don't say so yet, so your package manager may warn about unmet peers when you install.

These warnings are safe to silence:

| Package                            | Wants                   | Gets | How we know it works                                                             |
| ---------------------------------- | ----------------------- | ---- | -------------------------------------------------------------------------------- |
| `@escape.tech/graphql-armor`       | `@apollo/server` 4 or 5 | 6    | [Tests][tests] for each of its limits                                            |
| `@as-integrations/aws-lambda`      | `@apollo/server` 5      | 6    | A [test][tests] that sends it a request                                          |
| `@as-integrations/azure-functions` | `@apollo/server` 4 or 5 | 6    | A [test][tests] that sends it a request                                          |
| `@as-integrations/fastify`         | `@apollo/server` 4 or 5 | 6    | A [test][tests] that sends it a request, and the end-to-end tests                |
| `@apollo/client` 3                 | `graphql` 15 or 16      | 17   | The Admin UI's end-to-end tests                                                  |
| `use-sync-external-store` 1.2      | `react` 16, 17 or 18    | 19   | Comes with `web3-token`, for its wallet pop-up, which Graphweaver doesn't render |

[tests]: ../../src/packages/server/src/apollo-server-compatibility.test.ts

With pnpm, add this to `pnpm-workspace.yaml`:

```yaml
peerDependencyRules:
  allowedVersions:
    "@as-integrations/aws-lambda>@apollo/server": "6"
    "@as-integrations/azure-functions>@apollo/server": "6"
    "@as-integrations/fastify>@apollo/server": "6"
    "@escape.tech/graphql-armor>@apollo/server": "6"
    "@apollo/client>graphql": "17"
    "use-sync-external-store>react": "19"
```

With pnpm 9 or earlier, put the same settings in the root `package.json`, under `pnpm.peerDependencyRules.allowedVersions`.

## If you see others

`graphql-query-complexity`, `graphql-ws`, `graphql-tag`, `graphql-scalars` and the `@graphql-codegen/*` packages all support graphql 17 in the versions Graphweaver v3 depends on. If you get a warning about one of them, an older version is coming from somewhere else in your project. `pnpm why <package>` shows where.
