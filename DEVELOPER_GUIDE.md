# Developer guide

## Requirements

- Node.js 22 (`.nvmrc`, Docker and CI)
- npm with `--legacy-peer-deps`
- Network access to the InternalDev GraphQL and indexer HTTP endpoints

Docker is required only for the production image or an optional local indexer
stack.

## Setup

```sh
nvm use
npm install --legacy-peer-deps
npm install --legacy-peer-deps --no-save ajv@^8.12.0 ajv-keywords@^5.1.0
cp .env.example .env
npm start
```

The app opens at http://localhost:3000. `.env.example` points GraphQL at
InternalDev and proxies `/api/indexer` through `src/setupProxy.js`.

## Source layout

```
src/
  App.tsx, index.tsx, runtimeConfig.ts, apollo-client.ts
  pages/          route screens
  components/     UI and composed views
  hooks/          live queries, polling, search, indexer status
  graphql/        gql documents
  utils/          amounts, DAG paths, time, search helpers
  styles/         global and page CSS
  setupProxy.js   npm start proxy for /api/indexer
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm start` | CRA development server |
| `npm run lint` | ESLint on production sources |
| `npm run format -- <files>` | Prettier on the listed files only |
| `npx tsc --noEmit` | Type check |
| `CI=true npm test -- --watchAll=false --runInBand` | Unit tests |
| `CI=true npm run build` | Production build; lint warnings fail |
| `npm run validate:graphql -- <endpoint>` | Check documents against a public schema |

## Debugging

- Config errors render `ConfigErrorScreen` and print the invalid keys
- GraphQL failures use Apollo `errorPolicy: none` by default
- Indexer status and address balances fail independently of Hasura
- If `REACT_APP_INDEXER_API_URL=/v1/indexer` and the proxy target is missing, `npm start` throws
- If `/api/indexer` returns the SPA HTML, `REACT_APP_INDEXER_PROXY_TARGET` is missing
- Validate a schema change against InternalDev or a local Hasura public role

## Optional local indexer

To develop against localhost Hasura, start the indexer stack from
`asi-chain-indexer`, then set the commented localhost values in `.env`,
including `REACT_APP_INDEXER_PROXY_TARGET=http://127.0.0.1:9090`. Point
`INDEXER_STATUS_URL` at the local indexer when running the Docker image.

## Related docs

- [CONTRIBUTING.md](CONTRIBUTING.md)
- [STYLEGUIDE.md](STYLEGUIDE.md)
- [ARCHITECTURE.md](ARCHITECTURE.md)
- [API_REFERENCE.md](API_REFERENCE.md)
