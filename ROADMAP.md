# Explorer roadmap

This file records shipped explorer behavior and the remaining work. Indexer
schema and backfill stay in the indexer repository.

## Shipped

- DAG-aware block identity: lists and height pages treat `block_hash` as the
  block key and group siblings by height
- Height overview at `/height/:height` with sibling paging, finality filters
  and deployment totals
- Search across heights, hashes, deploy IDs, transfers and vault addresses
- Transaction details with exact fees, native transfer lifecycle and pending
  watches
- Address page with indexer balance, transfer history and contract deployments
- Validators, validator history and the statistics dashboard, including indexer
  status
- Optional pending-deploy views when the indexer tracks validator buffers
- Exact amount display, CSV export, URL-backed filters and bounded polling
- Public Hasura role, runtime Docker config, and GraphQL schema validation
  against indexer `dev`

## Next

- [Explorer #80](https://github.com/asi-alliance/asi-chain-explorer/issues/80):
  evaluate GraphQL subscriptions for the remaining polling pages
- Optional `/activity` page with URL filters and a longer history
- Address labels for known validators, faucet and bridge contracts
- Statistics: metrics-bucket retention and an explicit block-time definition
- Remove repeated Proposer, Time and Status rows on Block Details
- Desktop keyboard and focus audit beyond the current tab sets
