# Explorer roadmap

Current focus: PR #86 carries the layout, Live Activity, block-page, search and
accessibility fixes on top of the PR #84 polish tracked in
[asi-chain-explorer#83](https://github.com/asi-alliance/asi-chain-explorer/issues/83).
This file records what PR #79, PR #84 and PR #86 ship and what remains; indexer
health is now part of the Statistics dashboard. Backend-dependent scope is
tracked separately in the indexer repository.

## Shipped in PR #98

- Home, Statistics, Validators and Transactions pause polling in hidden tabs and
  after five minutes without input; activity, visibility or the next poll
  resumes it.
- Home polls statistics every 15s, recent blocks every 30s, the block list every
  5s on page 1 and Live Activity every 10s. Later block pages do not poll.
- Statistics polls the indexer status every 15s and peak TPS every 30-60s.
- Validators polls the validator set every 60s and the proposer window every
  200s.
- Transactions polls counts every 5 minutes and the list every 30s on page 1;
  searches pause the list poll and debounce the count aggregates.
- The Pending and transaction live views keep WebSocket subscriptions but stop
  their HTTP fallback polling while idle.

## Shipped in PR #79

- Optional live pending deploys: one shared status subscription checks the
  indexer capability, the list and detail pages update over the GraphQL
  WebSocket with an HTTP fallback, and a per-signature watch follows a deploy
  until it is indexed or expires.
- Wallet address page: finalized spendable balance with an exact-value tooltip,
  indexed transfer history with a direction filter and keyset pagination, and
  outgoing pending deploys while tracking is enabled.
- One header omnibox for heights, block hashes, transaction IDs, transfers and
  wallet addresses, with grouped results and `Ctrl/Cmd+K` palette.
- Recent searches in local storage.
- Exact pending-deploy lookup by signature in the header and on `/search`.
- Height-first numeric search; a numeric query no longer scans hashes and IDs.
- `/block/{height}` sibling overview with prev/next height navigation,
  finalized/unfinalized filtering, parent/child counts and block-hash rows
  (moved to `/height/{height}` in #84).
- Recent Blocks grouping: one height cell per sibling group, block count,
  real finalization status and a local finalized-only filter. The finalized
  filter keeps polling, while only a text search pauses it.
- The legacy `/blocks` path redirects to the home page.
- Search result type tabs and copy/share actions.
- Mobile search panel and height overview.
- A 404 page for unknown paths, with the attempted path, the chain search
  and recovery links.
- Absolute favicon and manifest links for every route, and no missing
  `/favicon.svg` request in the browser console.
- Route-level code splitting: the home page ships with the shell, while charts
  and the syntax highlighter load only on the pages that use them. Removed the
  unused `react-window`, `react-virtualized`, `react-qr-code` and `react-csv`
  dependencies.
- Native controls and scrollbars follow the dark theme (`color-scheme: dark`).
- Transaction pages show the executed fee in ASI
  (`phlo_cost × phlo_price`, using the block's token decimals) plus the phlo
  breakdown and the `phlo_limit` precharge. Pending deploys still have no fee
  until the node reports their executed cost.
- Relative times read `just now` below 20 seconds and `a minute ago` below a
  minute, then fall back to date-fns. Absolute timestamps use the browser's
  local timezone and include its zone.
- Deployments in block 0 are labelled `Genesis`; their original RChain mainnet
  timestamp is available on hover instead of reading as the testnet's age.
- Transaction details keep one transaction ID with its copy action; the
  inclusion banner is replaced by a compact status icon whose tooltip explains
  the state, and an identical Signature box is no longer repeated.
- The transaction list splits deploys into non-overlapping All deploys,
  Contract deploys and Transfers tabs, so the counts add up instead of
  double-counting deploys that emitted a transfer.
- CSV export is a labeled `Export CSV` action in the table footer for blocks,
  deployments and transfers, with an entity-specific accessible name and the
  existing filenames.
- Home search and finalized-only filters, the `/transactions` tabs and
  transaction detail tabs are URL-backed and survive copy/share.
- Below 600 px the Recent Blocks Height column stays pinned while the table
  scrolls horizontally.
- Every route sets a descriptive browser title; unknown paths report
  `Page not found`.
- The `/search` Transfers tab restores filter-only ASI amount ranges.
- Source and Docker fallback precision is 18; historical rows keep their own `token_decimals`.
- Removed unused QR, Swagger, XLSX, Workbox and intersection-observer packages, updated the syntax highlighter and pinned nginx stable.
- Transaction tabs wrap on narrow screens instead of overflowing the page.
- The Statistics dashboard adds a consensus health card with participation,
  links the latest height and validator count, shows skeletons, a Retry state
  and a range-without-activity message, and keeps small rates readable instead
  of rounding them to zero.
- The validators page shows consensus health, stake-share bars, copyable keys
  and height links; proposer counts are labelled as the latest 1,000 blocks and
  load separately from the validator list. Validator history links the height
  and proposer and gives the block time an absolute-time tooltip.

## After PR #79

- A positive wallet balance below the eight-decimal display precision reads
  `<0.00000001 ASI`. The balance is a button: it toggles the full token
  precision, including trailing zeros, and exposes a copy action for the exact
  amount.
- Live Activity identifies DAG sibling blocks by hash, so blocks at one height
  no longer share a React key or read as duplicate rows.
- A single search match reads `Showing 1 result`; later pages keep the absolute
  result position.
- The DAG height overview moved to `/height/{height}`; legacy `/block/{number}`
  links redirect there and keep the `?status=` filter.

## Shipped in PR #84

Tracked in
[asi-chain-explorer#83](https://github.com/asi-alliance/asi-chain-explorer/issues/83).

- [x] Loading skeletons for stats, Recent Blocks and height summaries.
- [x] Explicit error and Retry states that keep the last loaded data visible.
- [x] Confirmed / Unfinalized status legend under the Recent Blocks filters.
- [x] Home search and filter controls stack at 600 px with no overflow at 390 px.
- [x] Finalized only is checked by default; `?finalized=0` explicitly shows all
      blocks, and the browser title follows the same default.
- [x] Recent Blocks rows have no hover tint, because the rows are not clickable;
      links keep their own hover affordance and green stays reserved for the
      Confirmed status.
- [x] Validator proposers in Recent Blocks link to the Validators page.
- [x] `/height/:height` always shows the height overview, including a single
      sibling, with singular `1 sibling block` copy.
- [x] Height copy sits next to the height value, sibling rows copy their block
      hashes, the sibling-count pill explains DAG siblings on hover, and copy
      actions report through a toast.
- [x] Live Activity shows skeleton rows while its three initial queries load.
- [x] Removed explicit `any` from the activity feed, search index, block
      details, validator pages, Home query variables and CSV exporter
      (90 → 60 remaining, mostly tests and legacy components).
- [x] Deployment cards and transaction pages no longer show block-level
      Sequence Number and Shard ID metadata; the block page keeps the real values.
- [x] Removed the unrouted BlocksPage, TransfersPage and DeploymentsPage, the
      unused BlockVisualization, BlockCard, LoadingSpinner and genesis-funding
      utility, and their tests. The hardcoded header ConnectionStatus was later removed in PR #86.
- [x] Indexer health moved into the Statistics dashboard: eight cards in two
      rows show the indexer status, sync progress and last indexed block with
      its lag. `/indexer-status` redirects to `/statistics`, and the separate
      Indexer navigation tab is gone.
- [x] The last indexed block time is labelled as block time, not as the status
      refresh time; the status card states that it polls every five seconds.
- [x] The SPA entry HTML revalidates (`Cache-Control: no-cache`) while hashed
      assets keep their long expiry, and the docker-image check asserts both
      the entry HTML and a deep route.
- [x] A missing `valid_after_block_number` no longer renders an empty row on a
      block deployment card; zero still renders.
- [x] Block pages show the node-reported block size, link deploy and transfer
      rows to transaction details, and count the deployments in the loaded
      block instead of the denormalized counter. The optional
      `blocks.block_size` query stays in schema validation and degrades to
      `N/A` on an indexer without migration 008 and for blocks indexed before
      that migration.
- [x] The height overview applies `?status=finalized` and
      `?status=unfinalized` in GraphQL before the first 100-sibling page and
      reads exact sibling and finalized totals from `blocks_aggregate` when the
      indexer exposes that public aggregate, with a loaded-sibling fallback.
      PR #86 adds Load more beyond that first page.
- [x] Search on the Contract deploys tab applies `_not: { transfers: {} }`
      before its 30-row limit, so newer transfer deploys cannot hide matching
      contract deploys.
- [x] The validators table labels `validator_bonds` heights as the latest stake
      snapshot, because the indexer writes a row for each block even when stake
      is unchanged.
- [x] CI uses `actions/checkout@v7` and `actions/setup-node@v7`.

## Shipped in PR #86

- The content container is 1440px. Overview cards occupy one full-width row;
  at 1400px and wider Live Activity sits in a sticky rail beside Recent Blocks,
  and below 1400px it stays above the blocks.
- Every Live Activity row is a real link: a block opens its exact DAG sibling,
  a transfer opens the transaction transfers tab, and a deployment opens the
  transaction page. Rows use a stretched title link and a visible focus ring.
- Live Activity does not repeat a transfer as both "Transfer" and
  "New Deployment"; a deploy that emitted transfers is represented once with
  the transfer amount and parties.
- The DAG height overview lists transactions from every visible sibling block
  and links each transaction and its source block.
- A specific sibling block with no deployments explains that it is one of N
  siblings and links to the height overview.
- The block summary proposer is a compact 8+8 key with the full key in the
  title and an accessible link to the validators page.
- The From -> To transfer icon is a fixed 32px circle instead of a 32x40
  ellipse caused by the inherited line height.
- Block deployment cards and the transaction list link deployer and transfer
  addresses through `WalletAddressLink`; the transaction page deployer is an
  address link too.
- The address page adds a Contract deployments table for deploys by
  `deployer_address` that emitted no transfer events.
- Address balances use an optional `INDEXER_ADDRESS_URL` upstream prefix. The
  default remains the indexer's `/api/address/` path; the Public Testnet
  explorer override points at `/api/indexer/address/`, so the local Docker
  image can read balances without changing the production route.
- Statistics adds a 30-day range, an AVG TPS card that shows the bucket width,
  a real 1-second Peak TPS card, and a compact warning when
  `network_metrics_buckets` is more than 30 minutes old.
- Home overview cards link to the latest height, validators and statistics
  views, with a hover/focus treatment and an arrow.
- Transaction search accepts vault addresses through `deployer_address` and is
  stored in `?q=`, so the search survives a refresh and can be shared.
- The header height result uses `blocks_aggregate` for the exact sibling count.
- Transaction search tabs use public aggregates for exact counts and the footer
  says `Showing 30 of N` when the row list is capped.
- `/search` adds Best match ordering: exact IDs first, then prefixes, then
  substrings, bounded to 20 matches per type.
- Live Activity and Recent Blocks labels reflect connecting, live, paused or
  offline instead of a fixed green "Live"; a failed feed shows an explicit
  unavailable state with Retry.
- Live Activity requests 10 blocks, 10 transfers and 10 deployments, keeps
  relative ages fresh with `useNow`, and pauses polling in a hidden tab.
- Height siblings and transactions page 100 and 50 at a time with Load more and
  exact aggregate totals; the Block Details proposer is compact with a copy
  action. Deployment pages advance the offset with a deploy-ID tie-breaker
  instead of growing the first request.
- Address contract deployments use the same next-page offset and append only
  unseen deploy IDs.
- The block summary keeps the height copy action; Block Details no longer
  repeats Height, so the same value is not shown twice.
- The hardcoded header ConnectionStatus is removed; the Home card is renamed
  Recent Activity to describe chain activity rather than connectivity.
- Pending deploy details show the earliest possible proposal height and state
  that inclusion is not guaranteed.
- Contract deployments on the address page show the exact total and Load more.
- Pending deploy details and list rows, plus native transfer lifecycle From/To
  cells, link vault addresses to `/address/{address}`.
- The home block table and Live Activity use a light `GET_LATEST_BLOCKS`
  without nested deployments; the latest transfer and deployment feeds select
  only rendered fields. The block detail page keeps its deployments.
- Statistics replaces "Transactions/sec" with the selected-range total,
  `Transactions (1d/6h/7d/1h)`, showing the transfer subset and the range
  average TPS. The performance chart states that TPS counts every deployment;
  tiny rates use `< 0.0001` instead of the misleading `< 0.01`.
- Statistics polling slows to 10s, 30s and 60s for 1d, 7d and 30d, and pauses
  while the tab is hidden. A range whose first active bucket starts late is
  labelled `Transactions (…, partial)`.
- Live Activity filters transfer deployments before its ten-row limit and shows
  `Updates paused` when a successful Home search stops block polling.
- Live Activity groups DAG siblings at one height into a single `Height #...`
  row that links to the height overview. New rows wait behind an `N new` action
  while the list is scrolled.
- Home pauses its statistics, recent-block and block-list polling in a hidden
  tab and refetches them when the tab returns.
- Transaction, address-deployment, address-transfer and validator-history
  failures show an explicit Retry instead of an empty list or a bare error.
- Transaction detail and transaction-list tabs replace the history entry, so
  Back returns to the previous page instead of walking through tab states.
- Transaction tabs expose `tablist`, `tab` and `tabpanel` roles with
  arrow/Home/End navigation and a roving tab stop instead of `aria-pressed`.
- The redundant "N deploys: X contract + Y with transfers" summary above the
  transaction-list tabs is removed; the tab labels carry the counts.
- Regression tests cover activity links and dedupe, DAG height transactions,
  the compact proposer and its copy action, tab history, the statistics total
  and 30-day/peak/freshness behavior, address deployment links and Load more,
  deployer-address search in every deploy tab, height Load more, live connection
  states, the Live Activity Retry state and height grouping, linked pending/native
  addresses, unified error/Retry states, offset pagination, partial metrics
  coverage, the earliest pending proposal and keyboard tab navigation; the
  image contract test covers the default, override and invalid address upstream;
  the suite has 463 tests in 40 suites.

## Available with indexer #70

Indexer #70 merged at `e2bb2aa`. The explorer can use `blocks_aggregate`,
`block_heights_view`, the public deployment/transfer aggregates and the
prefix/trigram search indexes without another indexer code change.

- The explorer now consumes those objects: exact height counts, exact search-tab
  totals, and bounded Best match ranking with exact/prefix/substring passes.
- Metrics-bucket seeding/backfill and `deployment_action` backfill remain
  indexer operations, not explorer code.

## Next

- [Explorer #80](https://github.com/asi-alliance/asi-chain-explorer/issues/80):
  evaluate GraphQL subscriptions for the remaining polling pages. Live Activity
  already has explicit error/Retry, timer-based ages, hidden-tab pause, DAG
  height grouping and the `N new` buffer; the remaining feed work is the
  subscription path.
- Optional `/activity` page with URL-backed All/Blocks/Transfers/Deploys
  filters and a longer virtualized history; the home card becomes a preview.
- Address page: add labels for known validators, the faucet and bridge
  contracts. Remaining text-only addresses are activity/search descriptions
  where the whole row is already a link, not table cells.
- Statistics: monitor metrics-bucket retention and backfill, and make the
  block-time definition explicit: Home averages recent blocks, while the
  Statistics card uses the per-height metric.
- Block Details still repeats Proposer, Time and Status from the summary cards;
  remove those rows once their copy and detailed timestamp needs are covered.
- Accessibility: desktop keyboard/focus audit beyond the tab sets, including
  the new retry controls.




