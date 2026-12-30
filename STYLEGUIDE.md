# Explorer style guide

This repository is a read-only React UI. The indexer and Hasura live outside
this tree. Follow [CONTRIBUTING.md](CONTRIBUTING.md) for branches and checks.

## Layers

| Layer      | Path                                                                           | Owns                                              |
| ---------- | ------------------------------------------------------------------------------ | ------------------------------------------------- |
| Shell      | `src/index.tsx`, `src/App.tsx`, `src/runtimeConfig.ts`, `src/apollo-client.ts` | Config, Apollo, routes                            |
| Pages      | `src/pages/`                                                                   | Route screens and URL state                       |
| Components | `src/components/`                                                              | Reusable UI and composed views                    |
| Hooks      | `src/hooks/`                                                                   | Live queries, polling, search, indexer status     |
| GraphQL    | `src/graphql/`                                                                 | Every `gql` document the app sends                |
| Utils      | `src/utils/`                                                                   | Amounts, heights, DAG paths, time, search helpers |
| Types      | `src/types/`                                                                   | Shared TypeScript shapes                          |
| Styles     | `src/styles/`                                                                  | Global tokens and page sheets                     |

Pages and components import GraphQL documents. They do not declare `gql`
templates. Utils stay free of React components. Hooks may call Apollo and
`fetch`, and they do not render markup.

## Naming

- Pages and components: `PascalCase` files, default export of the screen or widget
- Hooks: `useX.ts` or `useX.tsx`
- GraphQL exports: `GET_`, `SEARCH_`, `WATCH_`, or a fragment name in `UPPER_SNAKE`
- Utils: named `export function`

New TypeScript uses 2-space indent and single quotes. Existing files may keep
their current indent until a dedicated format change.

## Amounts and heights

Monetary values stay exact. Follow
[docs/release-acceptance/exact-amounts.md](docs/release-acceptance/exact-amounts.md).

- Parse raw integers with `bigint` helpers in `src/utils/amounts.ts`
- Keep `amount_asi` as a decimal string
- Display with truncate, never round up
- Reject unsafe JSON numbers instead of showing a rounded balance
- Treat block heights as decimal strings or `bigint`, not `Number`

## DAG

- Block identity is `block_hash`
- A height is not unique; sibling blocks share `block_number`
- Parents come from `parent_links`, children from `child_links`
- Height routes use `/height/:height`; a single sibling uses `/block/hash/:blockHash`

## Data loading

- HTTP GraphQL goes through Apollo
- Pending deploys use `useLiveQuery`: WebSocket first, HTTP fallback
- Other lists poll only while `usePageActive()` is true
- Indexer status and address balances use `REACT_APP_INDEXER_API_URL`
- Default Apollo `errorPolicy` is `none`

## UI

- Prefer existing CSS tokens in `src/styles/global.css`
- Page-specific rules live in the matching `src/styles/*.css` file
- Header, search and breadcrumb components live in their own folders with a
  colocated `*.module.css` file. Shared tokens stay in `global.css`.
- Style a component through its own classes and props. A parent does not
  restyle a child with descendant selectors.
- Explorer controls are written in this repository.
- Keep amount, hash and address copy actions available
- Status labels stay consistent: Confirmed / Unfinalized, Unverified for
  source-derived transfers

## Tests

- Colocate `*.test.ts` and `*.test.tsx` next to the module
- Use React Testing Library for screens
- Mock Apollo at the hook or client boundary
- Cover amount parsing, DAG paths and GraphQL document shape when those change

## Tooling

```sh
npm run lint
npm run format:check
npx tsc --noEmit
```

Format only the files you touch: `npm run format -- path/to/file`. Do not
reformat the whole `src` tree in an unrelated change.
