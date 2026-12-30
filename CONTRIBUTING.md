# Contributing

Create a feature branch from the latest `origin/dev` and open the pull request
against `dev`. Reserve `main` for release promotions from `dev`. Keep each
change focused, describe the behavior it changes, and include the commands you
ran.

## Branch names

Use a short prefix that matches the change:

- `feat/` for a new explorer behavior
- `fix/` for a bug fix
- `docs/` for documentation and specs
- `ci/` for workflow or image-contract changes
- `chore/` for tooling that does not change product behavior

## Before opening a pull request

Use Node.js 22. Install with the same commands as CI and the Docker build:

```sh
npm install --legacy-peer-deps
npm install --legacy-peer-deps --no-save ajv@^8.12.0 ajv-keywords@^5.1.0
```

Then run:

```sh
CI=true npm test -- --watchAll=false --runInBand
npx tsc --noEmit
npm run lint
CI=true npm run build
```

If the change touches GraphQL documents, also validate them against a public
Hasura endpoint:

```sh
npm run validate:graphql -- <hasura-graphql-endpoint>
```

The default schema check in CI uses the indexer `dev` branch.

## Product invariants

- The explorer is a read-only UI. It does not sign, fund, or submit deploys.
- Identify a block by `block_hash`. A height can contain several DAG siblings.
- Keep monetary values exact: raw integers and decimal strings, never
  floating-point arithmetic.
- GraphQL documents live under `src/graphql/`. Pages and components import them.
- Update README, ARCHITECTURE, API_REFERENCE, STYLEGUIDE or this file when a
  change affects setup, routes, schema usage or contributor rules.

## Documentation

Check claims against the code and the current InternalDev or local indexer
stack, not against an older branch. `docs/release-acceptance/` holds pinned
acceptance snapshots; do not treat those files as the living spec.

## License

By contributing you agree that your changes are licensed under the Apache
License 2.0.
