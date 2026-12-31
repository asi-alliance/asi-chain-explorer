# ASI Chain Explorer architecture

The explorer is a read-only React application. It does not index the chain and
does not talk to the node in the current UI. The Rust indexer writes PostgreSQL.
Hasura exposes that schema to the public role. The explorer reads Hasura over
GraphQL and reads indexer status and address balances over HTTP.

## Runtime

```
Browser
  ├─ GraphQL HTTP/WS  → Hasura public role
  └─ /api/indexer → indexer status and address balance
```

Local `npm start` uses InternalDev GraphQL directly and proxies `/api/indexer`
through `src/setupProxy.js`, which rewrites the public explorer path to
`/v1/indexer`. The production image writes endpoint URLs to `/config.js` and
nginx proxies `/api/indexer`.

## Application layers

See [STYLEGUIDE.md](STYLEGUIDE.md).

- `src/runtimeConfig.ts` validates public endpoints
- `src/apollo-client.ts` splits queries to HTTP and subscriptions to `graphql-ws`
- `src/App.tsx` owns routes; Home is eager, other pages are lazy
- `src/graphql/` holds every live `gql` document
- Pages and composed components call Apollo or the indexer REST helpers

Apollo cache keys use `blocks.block_hash`, `deployments.deploy_id`,
`transfers.id`, `validators.public_key` and `pending_deploys.sig`. Default
`errorPolicy` is `none`.

## DAG model the UI consumes

- `blocks` primary key is `block_hash`
- One `block_number` can contain several sibling blocks
- Parents are `parent_links` from `block_parents`
- Children are `child_links`
- Finality is `blocks.finalization_status`
- Height overview is `/height/:height`; one sibling is `/block/hash/:blockHash`

The indexer stores every served sibling. The explorer does not choose a main
chain.

## Data the UI reads

| Object | Use |
| --- | --- |
| `blocks`, `blocks_aggregate` | Lists, height siblings, counts |
| `deployments`, `deployments_aggregate` | Transaction lists and details |
| `transfers`, `transfers_aggregate` | Transfer lists, address history |
| `validators`, `validator_bonds` | Validator pages |
| `network_stats` | Home, validators, statistics |
| `pending_deploys`, `indexer_state` | Optional pending views, indexed height and transaction tab totals |
| `native_transfer_lifecycle` | Native call outcomes on a deploy |
| `get_network_metrics`, `get_peak_tps` | Statistics charts |
| Indexer `GET /status` | Sync cursor, lag, last indexed block |
| Indexer `GET /address/{address}` | Finalized spendable balance |

Hasura public SELECT is limited to 5000 rows. Aggregates are public on
`blocks`, `block_heights_view`, `deployments`, `transfers`,
`transaction_history_view` and `pending_deploys`. The live UI counts siblings
with `blocks_aggregate` and does not query `block_heights_view` directly.

## Amounts

Raw integers and decimal strings stay exact. See
[docs/release-acceptance/exact-amounts.md](docs/release-acceptance/exact-amounts.md)
and `src/utils/amounts.ts`. Display truncates; it does not round up.

## Live updates

- Home, transactions, validators and statistics poll while the tab is active
- Pending deploys use `useLiveQuery`: WebSocket, then 5 s HTTP fallback
- Indexer status polls every 15 s
- Hidden tabs and five minutes without input pause polling

## Optional local stack

A developer can still run a local observer, indexer and Hasura. That path is
documented in the indexer repository. This frontend only needs a public GraphQL
URL and an indexer HTTP prefix.
