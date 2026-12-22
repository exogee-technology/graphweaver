# Database `driverOptions`

Graphweaver v3 uses MikroORM 7, which passes `driverOptions` straight to the database client (`pg`, `mysql2` and so on). In v2 they went to knex, which expected the client's settings under `connection`.

If you have a nested `connection`, move what's inside it up a level:

```ts
// v2
driverOptions: {
  connection: {
    ssl: {
      ca: rdsCertificates;
    }
  }
}

// v3
driverOptions: {
  ssl: {
    ca: rdsCertificates;
  }
}
```

Graphweaver v3 throws an error when it connects if `driverOptions.connection` is still there, because otherwise your TLS settings might not be used. Check this in every environment, as production often has TLS settings that local development doesn't.
