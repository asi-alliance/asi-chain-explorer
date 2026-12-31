<div align="center">

# ASI Chain: Block Explorer

[![Status](https://img.shields.io/badge/Status-BETA-FFA500?style=for-the-badge)](https://github.com/asi-alliance/asi-chain-explorer)
[![Version](https://img.shields.io/badge/Version-0.1.0-A8E6A3?style=for-the-badge)](https://github.com/asi-alliance/asi-chain-explorer/releases)
[![License](https://img.shields.io/badge/License-Apache%202.0-1A1A1A?style=for-the-badge)](LICENSE)
[![Docs](https://img.shields.io/badge/Docs-Available-C4F0C1?style=for-the-badge)](https://docs.asichain.io/explorer/usage/)

<h3>Blockchain Explorer and Indexer Infrastructure for ASI Chain</h3>

Part of the [**Artificial Superintelligence Alliance**](https://superintelligence.io) ecosystem

*Uniting Fetch.ai, SingularityNET and CUDOS*

</div>

---

**ASI Chain Explorer** is a modern, real-time blockchain explorer that provides comprehensive insights into blocks, transactions, validators, and network statistics on the ASI Chain network through an intuitive web interface.

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Technology Stack](#technology-stack)
4. [Project Structure](#project-structure)
5. [Installation](#installation)
6. [Configuration](#configuration)
7. [Documentation](#documentation)
8. [Contributing](#contributing)
9. [License](#license)

---

## Overview


ASI Chain Explorer is a React web interface for browsing blocks, deployments,
transfers, validators and network statistics. The
[Rust indexer](https://github.com/asi-alliance/asi-chain-indexer) stores chain
data in PostgreSQL. Explorer reads that data through Hasura's GraphQL API.
You can deploy Explorer independently of the indexer.

## Core Functionality
- **Block Explorer**: Real-time block monitoring with detailed information, grouped by DAG height
- **Height Overview**: A height can contain several sibling blocks; `/height/{height}` lists every sibling with finalization status, parent/child links, previous/next height navigation, a copy-height action and per-sibling block-hash copy buttons; siblings page 100 at a time and the deployments across the height page 50 at a time with **Load more** and exact aggregate totals
- **Search**: One header omnibox for heights, block hashes, deploy IDs, indexed transfers and vault addresses, with grouped results, an exact block count at a height, a `Ctrl/Cmd+K` palette, recent searches and ASI amount-range filters on the Transfers tab; `/transactions` searches deployer keys and vault addresses too, keeps `?q=` in the URL, and shows aggregate tab totals (compact on the tabs, exact on hover and in the footer) instead of the 30-row sample; `/search` offers Best match ranking: exact IDs, then prefixes, then substrings, with at most 20 matches per type
- **Transaction Viewer**: Details with the executed fee in ASI (`phlo_cost × phlo_price`), one copyable transaction ID, a compact status tooltip, local absolute timestamps, relative age and `Genesis` labels for block-0 RChain mainnet records; deployment cards and transaction pages no longer repeat block-level Sequence Number and Shard ID metadata. Overview, Code, Transfers and Block Info form an ARIA tab set with arrow, Home and End keys
- **CSV Export**: An `Export CSV` action at the bottom of Recent Blocks and the transaction tables downloads up to 5000 recent rows (`recent_blocks.csv`, `recent_deployments.csv` or `recent_transfers.csv`)
- **Pending Deploys** (optional): Deploys in the validators' deploy buffers that no indexed block includes yet, updated live over the GraphQL WebSocket (Pending page). Shown only when the indexer reads validator buffers; deploy details state the earliest possible proposal height
- **Native Transfer Calls**: Calls that a deploy started or completed, with pending, completed, rejected or coalesced status (Transfers tab of a deploy)
- **Unverified Transfers**: When the indexer runs with replay extraction disabled, standard Rust client and Wallet SDK requests are stored as unverified transfers. The ASI transfers list leaves their status blank so only confirmed rows show a status indicator; transaction details, search results and address history keep the neutral **Unverified** label with a tooltip explaining that the transfer was inferred from the deploy request, the deploy is on-chain, and the movement is not counted as a confirmed balance movement
- **Validator Dashboard**: Active validators with stake distribution appear under an **Active Validators** heading, while the summary cards show active ASI staked and average active stake; not-proposing, bonded-not-active and inactive validators are listed separately and are not counted in active totals
- **Network Statistics**: Network Dashboard with latest height, block time, AVG TPS (bucket width shown), Peak TPS (1-second window), validator and consensus cards, links into the height and validators pages, and explicit loading, retry and empty-range states; polling slows to 10s/30s/60s for 1d/7d/30d and pauses in a hidden tab or after five minutes without input; a range whose first active bucket starts late is labelled partial. Home pauses its stats, recent-block and block-list polls in a hidden tab or after five minutes without input and refreshes them on return
- **Genesis Funding**: Complete visibility of initial token distribution
- **Shareable views**: Home filters (`?q=`, `?finalized=0` for all blocks), the `/transactions` tabs (`?tab=contract`, `?tab=other`, `?tab=transfers`) and transaction detail tabs (`?tab=code`, `?tab=transfers`, `?tab=block`) live in the URL; every route also sets a descriptive browser title
- **Live status**: Live Activity reports `Connecting`, `Live`, `Degraded` or `Offline`, and Recent Blocks reports `Connecting:`, `Live Updates`, `Updates paused` or `Offline`, from the actual query state instead of a fixed green badge; a failed feed shows **Activity is unavailable** with a compact Retry, relative ages refresh on a timer, up to 30 activities are kept, polling pauses in a hidden tab or after five minutes without input, new rows wait behind an `N new` action while the list is scrolled, and DAG siblings at one height share a single `Height #...` row
- **Bounded lists**: Height siblings, height deployments and address contract deployments show the exact aggregate total and grow with **Load more**; the deployment lists advance the offset by 50 rows with a deploy-ID tie-breaker instead of growing the first request; Block Details keeps the full proposer key behind **Copy proposer**, while the height copy action stays on the summary card
- **Address contract deployments**: `/address/{address}` lists smart-contract deployments submitted by the address, with a real total, Load more and links to the deploy and its height
- **Accessibility**: Transaction tabs use `tablist`/`tab`/`tabpanel` roles with a roving tab stop and arrow/Home/End navigation; status badges and icon-only actions carry accessible names; pending-deploy and native-transfer addresses link to the address page
- **Finalized by default**: Recent Blocks starts with Finalized only checked; `?finalized=0` explicitly shows all blocks, and the browser title follows the selected view
- **Validator links**: proposer addresses in Recent Blocks open the Validators page with the full public key in the tooltip and accessible name
- **Mobile Recent Blocks**: below 600 px the Height column stays pinned while the table scrolls horizontally; the search, Clear and Finalized-only controls stack without horizontal overflow
- **Loading and Retry**: Recent Blocks uses skeleton rows, network cards and height summaries use skeleton cards, Live Activity shows activity skeletons, and failed stats/blocks/height, transaction, address-history and validator-history reads show an explicit Retry without discarding the last loaded data
- **Status Legend**: Confirmed and Unfinalized labels sit under the Recent Blocks filters with the same colours as the table and height overview
- **Route fallback**: Unknown paths render a 404 page with the attempted path, chain search and recovery links; the legacy `/blocks` path redirects to `/`

## Architecture

### System Components

```

┌─────────────────────────────────────────────────────────────┐
│                   Hasura GraphQL + Indexer                  │
│  - Hasura GraphQL Engine                                    │
│  - GraphQL API over HTTP and WebSocket                      │
│  - WebSocket subscriptions for pending deploys              │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      │ GraphQL (HTTP + WebSocket)
                      │
┌─────────────────────▼───────────────────────────────────────┐
│                  React Explorer Frontend                    │
│  - Block browser and DAG height overview                    │
│  - Transaction viewer with fee in ASI                       │
│  - Validator dashboard                                      │
│  - Network statistics                                       │
│  - Lazy-loaded routes                                       │
└─────────────────────────────────────────────────────────────┘
```

### Data Flow

1. **Block Synchronization**: Indexer reads blocks, deploy reports and the pending-deploy buffers from the ASI Chain node through its gRPC and HTTP APIs
2. **Data Processing**: Each block is processed to extract deployments, transfers, validator bonds, and network state
3. **Database Storage**: Processed data is stored in PostgreSQL with proper relationships and indices
4. **GraphQL Exposure**: Hasura automatically generates GraphQL API from database schema
5. **Frontend Query**: React application queries the GraphQL API over HTTP and polls for block and statistics updates; pending deploys and outgoing pending deploys use WebSocket subscriptions with an HTTP fallback, while indexer status polls its `/status` endpoint every 15 seconds
6. **User Interface**: Data is rendered in the web interface with visualizations and navigation

## Technology Stack

- **React 19.1.1**: UI framework
- **TypeScript 4.9.5**: Type-safe JavaScript
- **Apollo Client 3.13.9**: GraphQL client with caching and polling
- **React Router 7.7.1**: Client-side routing
- **Framer Motion 11.11.17**: UI animations
- **Recharts 3.1.1**: Data visualization
- **date-fns 3.6.0**: Date formatting
- **lucide-react 0.536.0**: Icons
- **papaparse 5.5.3**: CSV parsing
- **React.lazy**: Route-level code splitting; charts and the syntax highlighter
  load only on the pages that use them

### Infrastructure

- **PostgreSQL 18.6**: Primary data store (indexer stack)
- **Hasura GraphQL Engine v2.51.4**: GraphQL API layer (indexer stack)
- **Docker**: Containerization
- **nginx**: Frontend web server

## Project Structure

```
asi-chain-explorer/
│   src/
│   │   ├── components/      # Reusable UI components
│   │   ├── pages/           # Route-based page components
│   │   ├── graphql/         # GraphQL queries and subscriptions
│   │   ├── hooks/           # Custom React hooks
│   │   ├── utils/           # Utility functions
│   │   ├── types/           # TypeScript type definitions
│   │   └── styles/          # Global styles
│   ├── public/              # Static assets
│   ├── docker-compose.standalone.yml
│   ├── Dockerfile           # Production container image
│   ├── nginx.conf           # Nginx configuration
│   └── package.json         # Node.js dependencies
│
└── .github/
    └── workflows/           # CI/CD pipeline definitions
```

## Installation

### Prerequisites

- Docker 20.10 or higher
- Docker Compose 2.0 or higher
- Node.js 22 (for local frontend development; the Docker build and CI use Node.js 22)

### Quick Start with Docker Compose

#### Start Explorer Frontend

If you already have an indexer and a public GraphQL endpoint, skip to the
Explorer commands below. For a new stack, set up the backend first.

1. Follow the [Rust indexer quick start](https://github.com/asi-alliance/asi-chain-indexer/blob/dev/README.md#quick-start).
   Its Compose stack applies the PostgreSQL migrations and starts the indexer.
2. In the same indexer checkout, follow the
   [Hasura setup](https://github.com/asi-alliance/asi-chain-indexer/blob/dev/README.md#optional-graphql-api-for-explorer).
   Export `HASURA_ADMIN_SECRET` in the indexer shell, start the optional
   Hasura service and run `bash scripts/full-init-hasura.sh` with curl and jq
   installed. The script grants the public role read access. Keep the admin
   secret out of the Explorer environment.

Start the frontend from the Explorer repository root.

```bash
cp .env.example .env
# Set the GraphQL URLs and INDEXER_STATUS_URL for your indexer stack

# Start frontend
docker compose -f docker-compose.standalone.yml up -d
```

Frontend will be available at http://localhost:3001

**Note:** The indexer works independently - you can use the GraphQL API (http://localhost:8080/v1/graphql) without running the frontend.

#### Or use the deploy-docker.sh script

```bash
# Deploy with script
./deploy-docker.sh start

# Other commands
./deploy-docker.sh stop     # Stop the explorer
./deploy-docker.sh restart  # Restart the explorer
./deploy-docker.sh logs     # View logs
./deploy-docker.sh status   # Check status
./deploy-docker.sh rebuild  # Rebuild after code changes
```


### Local Development Setup

Default local development talks to the InternalDev indexer. A local node,
indexer and Hasura stack is optional.

1. Use Node.js 22 (`nvm use` reads `.nvmrc`).
2. Install dependencies (the same commands as the Docker build):
```bash
npm install --legacy-peer-deps
npm install --legacy-peer-deps --no-save ajv@^8.12.0 ajv-keywords@^5.1.0
```

3. Create a `.env` file:
```bash
cp .env.example .env
```

The example points GraphQL at
`https://explorer.asi-chain.singularitynet.dev/v1/graphql`, keeps the Docker
path `/api/indexer`, and proxies that path through `src/setupProxy.js`.

4. Start the development server:
```bash
npm start
```

Application will open at http://localhost:3000

To use a local Hasura instead, set the commented localhost values in
`.env.example` and run the indexer stack first.

## Configuration

### Protocol 7 preview

Build the static site with `REACT_APP_PROTOCOL_PROFILE=ca-canary`,
`REACT_APP_NATIVE_TOKEN_DECIMALS=18` and an optional `REACT_APP_NETWORK_NAME`.
For a subdirectory, set `PUBLIC_URL=/explorer` at build time and serve the
bundle under `/explorer/` with a fallback to `/explorer/index.html` for client routes.
The default build keeps the existing network UI. For a root-path Docker
deployment, the production build accepts `REACT_APP_PROTOCOL_PROFILE` and
`REACT_APP_NETWORK_NAME` as build arguments.

Point both GraphQL URLs in `config.js` at a read-only endpoint such as
`/explorer/graphql` with WebSocket upgrades enabled. Set
`REACT_APP_INDEXER_API_URL=/explorer/indexer` and proxy only the filtered
status and address reads. Use a matching [Protocol 7 indexer](https://github.com/asi-alliance/asi-chain-indexer/pull/7)
with its genesis import completed. The address view reads the exact balance at
a finalized block. Indexed transfers cover genesis allocations only. An included
deploy does not prove execution success, and a missing cost is not a zero fee.
Keep transfer extraction disabled until the node provides
[settled events](https://github.com/F1R3FLY-io/f1r3node-rust/issues/1556).

### Explorer Environment Variables

[.env.example](.env.example) lists every variable that the code, the Dockerfile
or nginx reads. Every `REACT_APP_*` value is public: every visitor can read it.
Do not put a credential in one. The explorer sends no Hasura admin secret or
bearer token: it reads only what the public role exposes.

The four endpoint variables (GraphQL HTTP, GraphQL WebSocket, indexer API, node
URL) are runtime values in the Docker image. The container writes them to
`/config.js` at startup, so one image works for every network. Docker build
arguments with the same names only set defaults. The container exits when
`REACT_APP_GRAPHQL_URL` or `REACT_APP_GRAPHQL_WS_URL` is missing, uses the wrong
or an uppercase scheme, has a port outside 1-65535, contains credentials, a query
or a fragment, or contains characters such as quotes, backslashes, angle brackets
or spaces. The browser applies the same rules (`scripts/runtime-config-cases.tsv`).
With `npm start` and `npm run build`, these variables are build-time values. A
production bundle without them shows a configuration error and never falls back
to localhost.

A same-origin path such as `/v1/graphql` needs a reverse proxy in front of the
explorer that routes that path to Hasura, for both HTTP and WebSocket. The nginx
in the image proxies indexer status and address balances. Without a GraphQL proxy, use
absolute Hasura URLs.

`REACT_APP_NATIVE_TOKEN_DECIMALS` stays a build-time value. Indexed rows carry
their own `token_decimals`; this fallback applies to wallet balances from nodes
that report no `nativeTokenDecimals`, and to deploy fees or amounts whose block
has no token metadata. Rows without it use 18 on current networks. Build a
separate image only when the fallback must change.

| Variable | Description | Default |
|----------|-------------|---------|
| `REACT_APP_GRAPHQL_URL` | Hasura GraphQL HTTP endpoint: `http(s)://` URL or same-origin path. Required | `npm start` only: InternalDev GraphQL URL |
| `REACT_APP_GRAPHQL_WS_URL` | Hasura GraphQL WebSocket endpoint: `ws(s)://` URL or same-origin path. Required | `npm start` only: InternalDev GraphQL WS URL |
| `REACT_APP_INDEXER_API_URL` | Public base path for indexer status and address balances | `/api/indexer` |
| `REACT_APP_INDEXER_PROXY_TARGET` | `npm start` proxy target for `/api/indexer`. A public explorer origin is rewritten to `/v1/indexer`. Port `9090` is treated as a local indexer. Not used by the production image | Empty: proxy stays off |
| `REACT_APP_RCHAIN_NODE_URL` | Node HTTP API for the wallet balance lookup (not mounted in the current UI) | Same origin |
| `INDEXER_STATUS_URL` | Server-side indexer `/status` URL for nginx (runtime, not in the bundle) | `http://host.docker.internal:9090/status` |
| `INDEXER_ADDRESS_URL` | Server-side upstream prefix for address balances, ending in `/`; the wallet address is appended. Set it when status and address routes differ | `INDEXER_STATUS_URL` without `/status` + `/api/address/` |
| `REACT_APP_NATIVE_TOKEN_DECIMALS` | Fallback precision for balances, fees and amounts whose source row has no `token_decimals`. Build time only, also in the Docker image | `18` |
| `REACT_APP_FEEDBACK_FORM_URL` | URL that receives the feedback form | Empty |
| `REACT_APP_JSAPI_URL`, `REACT_APP_CAPTCHA_TOKEN` | AWS WAF CAPTCHA for the feedback form | Empty |

## Documentation

For detailed technical documentation, see:

- **[CONTRIBUTING.md](CONTRIBUTING.md)** - Branch from `origin/dev`, pull requests target `dev`
- **[STYLEGUIDE.md](STYLEGUIDE.md)** - Code layers, amounts, DAG identity, and tests
- **[ARCHITECTURE.md](ARCHITECTURE.md)** - System architecture, component interactions, database schema, and performance considerations
- **[API_REFERENCE.md](API_REFERENCE.md)** - Complete GraphQL API reference with query examples and best practices
- **[DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md)** - Development setup, debugging, and optimization guidelines
- **[ROADMAP.md](ROADMAP.md)** - Shipped explorer work and remaining items

## Support

For issues or questions:
- GitHub Issues: [asi-chain-explorer](https://github.com/asi-alliance/asi-chain-explorer/issues)
- Documentation: [ASI Chain Docs](https://docs.asichain.io/explorer/usage/)



## Environment Configuration

### Core Environment Variables
```env
REACT_APP_GRAPHQL_URL=https://explorer.asi-chain.singularitynet.dev/v1/graphql
REACT_APP_GRAPHQL_WS_URL=wss://explorer.asi-chain.singularitynet.dev/v1/graphql
REACT_APP_INDEXER_API_URL=/api/indexer
INDEXER_STATUS_URL=http://host.docker.internal:9090/status
```

The explorer needs no Hasura credential and does not send one. Every page uses
the Hasura `public` role. Before you deploy this image, make sure that the target
Hasura has:

- `HASURA_GRAPHQL_UNAUTHORIZED_ROLE=public`. Without it, every page fails.
- The public-role permissions granted by [the Hasura initialization script](#start-explorer-frontend):
  `select` on the explorer tables and views with `limit: 5000`, and aggregates
  on `blocks`, `block_heights_view`, `deployments`, `transfers`,
  `transaction_history_view` and `pending_deploys`.

The `GraphQL Schema` workflow validates every explorer operation against the
schema that Hasura gives to an unauthenticated request after that script. It does
not check the row limit. The CSV export requests 5000 rows, so a lower limit
shortens the export. A documented optional field such as `blocks.block_size` is
skipped only while the target indexer does not expose it; the strict paired run
described under [GraphQL schema compatibility](#graphql-schema-compatibility)
fails if the field is missing.

Run the published image with the public endpoints of the target network:

```bash
docker run -p 3001:80 \
  -e REACT_APP_GRAPHQL_URL=https://hasura.example.com/v1/graphql \
  -e REACT_APP_GRAPHQL_WS_URL=wss://hasura.example.com/v1/graphql \
  -e INDEXER_STATUS_URL=http://asi-indexer:9090/status \
  asi-explorer:latest
```

When the target is the Public Testnet, its public explorer exposes address
balances under `/api/indexer/address/` rather than the indexer's own
`/api/address/` route. Point the server-side address upstream at that prefix;
the status source stays the same:

```bash
docker run -p 3001:80 \
  -e REACT_APP_GRAPHQL_URL=https://explorer.testnet.asichain.io/v1/graphql \
  -e REACT_APP_GRAPHQL_WS_URL=wss://explorer.testnet.asichain.io/v1/graphql \
  -e INDEXER_STATUS_URL=https://explorer.testnet.asichain.io/api/indexer/status \
  -e INDEXER_ADDRESS_URL=https://explorer.testnet.asichain.io/api/indexer/address/ \
  asi-explorer:latest
```

`scripts/test-docker-image.sh` builds the image and checks this startup contract.

## API Endpoints

The indexer cards on the Network Dashboard poll the current indexer's `/status`
response every 15 seconds after the preceding request completes. They show the
stored sync cursor, the node's finalized height, sync progress and the time of the
last indexed block, not the time of the latest status check. Missing data and
failed requests show an unavailable state; failed refreshes clear the previous
status.

Production nginx proxies `GET /api/indexer/status` to `INDEXER_STATUS_URL`.
For `GET /api/indexer/address/{address}` it appends the address to
`INDEXER_ADDRESS_URL`, which defaults to the status host plus `/api/address/`.
Set `INDEXER_ADDRESS_URL` when the public status and address routes differ, as
on the Public Testnet explorer. Static hosting requires an equivalent ingress
route with caching disabled and an indexer that implements address lookup.
The address page captures the indexer's `last_indexed_block` and highest transfer ID
when opened. It shows the captured height and warns when it trails the balance.
All, Incoming and Outgoing share these bounds. Self-transfers appear once in All
and in both directional views. Pages continue after the last displayed block
number and transfer ID in descending order. Select **Refresh** to fetch the latest
finalized balance and return to the first page of newly indexed history with the
same direction filter. A refresh keeps the previous balance visible while the
lookup runs; if the lookup fails, the page reports the error and labels the block
as the last loaded one. The balance keeps at most eight decimals, truncated
without rounding up; a positive balance below that precision reads
`<0.00000001 ASI`. Click the balance to switch to the full token precision,
including trailing zeros, and use the copy action for the exact amount; click
again to return to the compact form. A
failed read is retried twice; the warning offers **Retry**, and leaving the page
does not cancel a read that is still in flight. A back/forward-cache restore
refreshes the snapshot. When the indexer tracks pending deploys, the page also
lists the latest deploys that this address submitted, above the indexed transfers.
These are deploy submissions, not transfers: they do not change the finalized
balance and do not appear as transfer rows. Incoming pending transfers stay
invisible until their deploy executes and the indexer stores the block.
Set that server-side URL to the monitoring endpoint reachable from the explorer
container. Compose supplies a host-gateway alias for the default host port 9090;
on a shared Docker network it can instead be `http://asi-indexer:9090/status`.
Keep `REACT_APP_INDEXER_API_URL=/api/indexer` for Docker nginx and `npm start`.
`src/setupProxy.js` forwards `/api/indexer` to `REACT_APP_INDEXER_PROXY_TARGET`
and strips local cookies and authorization headers. The indexer itself does not
enable browser CORS. The browser never needs an admin credential.
Keep the indexer database timezone at UTC: its current monitoring response emits
timestamps without a timezone suffix. Nginx resolves the monitoring upstream at
startup; reload it if a named upstream's address changes.
When using a shared-network container name, start that upstream first so its name
resolves before nginx starts.

### Local Development
- **Explorer UI**: `http://localhost:3000` (`npm start`) or `http://localhost:3001` (Docker Compose)
- **GraphQL**: InternalDev `https://explorer.asi-chain.singularitynet.dev/v1/graphql`, or local Hasura `http://localhost:8080/v1/graphql`

## Available Pages

- `/` - Home dashboard with network overview and Recent Blocks with a footer CSV export; finalized-only is the default, `?q=` preserves the search and `?finalized=0` shows all blocks
- `/blocks` - Redirects to `/`; the home page is the block list
- `/height/:height` - Height overview; the `?status=finalized` and `?status=unfinalized` filters run in GraphQL before the first 100-sibling page, siblings and transactions load with Load more, and exact sibling/finalized/deployment totals come from public `blocks` and `deployments` aggregates when the indexer exposes them (older indexers fall back to the loaded sample)
- `/block/hash/:blockHash` - Details for one specific block, including its size when the indexer exposes `blocks.block_size` (older indexers and blocks indexed before migration 008 show `N/A`), deployments and transfers; deploy IDs and transfer rows link to `/transaction/:id`, and the full proposer key is available through **Copy proposer**
- `/block/:blockNumber` - Legacy height URL; redirects to `/height/:blockNumber` and preserves the query string
- `/transactions` - All deploys, ASI transfers (rows from `transfers`, including unverified requests), Contract deploys (`deployment_type='smart_contract'`) and Other deploys (non-contract deployments without transfer rows) tabs with a footer CSV export; `?tab=transfers`, `?tab=contract` and `?tab=other` open a tab directly, and `?q=` searches deploy IDs, block hashes, deployer keys and vault addresses in every deploy tab
- `/pending` - Deploys in the validators' deploy buffers that no indexed block includes yet (the navigation tab appears only when the indexer tracks pending deploys)
- `/transaction/:transactionId` - Deploy details: executed fee in ASI, code, transfers with native transfer calls and block. Shows one copyable ID, a status tooltip, local and relative timestamps; block-0 records carry a Genesis label. `?tab=code`, `?tab=transfers` and `?tab=block` open a tab directly. A pending deploy shows its pending state until it is indexed.
- `/validators` - Current validators with consensus health, stake-share bars, copyable keys, height links, the latest stake snapshot (labelled as a snapshot, not a new bond event), proposer counts over the latest 1,000 blocks and a separate inactive table
- `/validator-history` - Bond set at a chosen height; the height links to the height overview, the proposer links to the validators page, and the block time carries an absolute-time tooltip
- `/statistics` - Network Dashboard with height, block time, AVG TPS, Peak TPS, validators, consensus, indexer status, sync progress and the last indexed block
- `/search` - Search results for a height, hash, deploy ID or address, with type tabs and copy/share actions
- `/address/:address` - Spendable balance at the latest finalized block, indexed transfer history with direction filters, pending submissions, and smart-contract deployments with a real total and Load more
- `/indexer-status` - Redirects to `/statistics`; indexer health is part of the Network Dashboard
- Any unknown path - 404 page with the chain search and recovery links

The `/transfers` and `/deployments` routes are disabled in `src/App.tsx`.

## Docker Container Management

```bash
# Check container status
docker ps | grep asi-explorer

# View container health
docker inspect asi-explorer --format='{{.State.Health.Status}}'

# Check environment variables
docker exec asi-explorer printenv | grep REACT_APP

# Remove container and image
docker stop asi-explorer
docker rm asi-explorer
docker rmi asi-explorer:latest
```

## File Structure

### Essential Files (Production Required)
- `src/` - React application source
- `public/` - Static assets
- `package.json` - Dependencies; the lockfile is generated locally and is gitignored
- `tsconfig.json` - TypeScript config
- `Dockerfile` - Container definition
- `docker-compose.standalone.yml` - Docker Compose config
- `docker-entrypoint.sh` - Runtime configuration
- `docker/write-runtime-config.sh` - Writes and validates `/config.js`
- `nginx.conf` - Web server config
- `deploy-docker.sh` - Deployment automation


## Performance Metrics

- **Initial JS**: ~228 kB gzip for the shell and home page
- **On-demand chunks**: Statistics (charts) ~135 kB gzip; the transaction detail vendor chunk (code highlighter and toast styles) ~229 kB gzip
- **Recent Blocks**: 5 s polling on the first page, also while the finalized-only filter is on; a text search, older pages and an idle tab pause it
- **Live pending data**: WebSocket subscriptions with a 5 s HTTP fallback
- **Home filter**: 250 ms debounce; the header omnibox uses six-row batches per result type
- **Docker Image**: ~80MB (nginx Alpine runtime)

## Troubleshooting

### Common Issues

1. **Container won't start**
   - Ensure Docker is running: `docker info`
   - Check port 3001 is available: `lsof -i :3001`

2. **No data showing**
   - Verify GraphQL endpoint: `curl -s https://explorer.asi-chain.singularitynet.dev/v1/graphql -H 'content-type: application/json' -d '{"query":"{ blocks(limit: 1) { block_number } }"}'`
   - Check container logs: `docker logs asi-explorer`

3. **Build failures**
   - Clear Docker cache: `docker system prune -a`
   - Rebuild: `./deploy-docker.sh rebuild`

## License

Copyright 2025 Artificial Superintelligence Alliance

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) file for details.

ASI Alliance founding members: Fetch.ai, SingularityNET, and CUDOS

## Contributing

Create a branch from the latest `origin/dev` and open the pull request against
`dev`. `main` is reserved for promotions from `dev`. See
[CONTRIBUTING.md](CONTRIBUTING.md) for branch names, required checks and product
invariants. The code and layer rules are in [STYLEGUIDE.md](STYLEGUIDE.md).

Known issues and bugs are tracked in the [Issues](https://github.com/asi-alliance/asi-chain-explorer/issues) section.
If you encounter a problem that is not listed, please open a new issue.

## Browser Support

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

## Exact token amounts

Raw balances and stake arithmetic use JavaScript `bigint`. Amounts cross JSON and
GraphQL as decimal strings and stay strings for display; monetary values must not
be parsed as JavaScript floating-point numbers. Unsafe numeric responses are
rejected instead of displaying a rounded balance.

Apply the [Rust indexer migrations](https://github.com/asi-alliance/asi-chain-indexer/tree/dev/migrations)
before deploying Explorer. The baseline includes legacy migrations 000–009.
For existing databases, complete any required history repair. The indexer
records `block_size` and maintains `block_heights`. The
[Hasura setup](#start-explorer-frontend) exposes `pending_deploys`,
`native_transfer_lifecycle`, `block_heights_view` and the public `blocks`
aggregates. Blocks indexed before migration 008 show `N/A` for block size until
they are re-indexed; other pages fall back cleanly on an older schema. Keep
`HASURA_GRAPHQL_STRINGIFY_NUMERIC_TYPES=true`.

Pending deploys are optional. A deploy waits only in the buffer of the validator
that received it: nodes do not gossip deploys, and an observer rejects them. The
explorer shows the Pending tab only when the indexer reports the
`pending_deploys_status` row in `indexer_state`, which it writes only while its
`PENDING_DEPLOYS_NODES` lists the validators. Navigation, the Pending list and deploy details share one status subscription.
The Pending page reads the list
through GraphQL subscriptions on `REACT_APP_GRAPHQL_WS_URL`.
Hasura can batch subscribers to each query shape. With a 500 ms refetch interval,
even one visible Pending page refreshes both the list and status twice per second.
Hidden tabs pause their subscriptions and fallback polling; a visible tab that
has been idle for five minutes stops its fallback polling until the next user
interaction. If the WebSocket fails, or the server does not acknowledge the
connection within 5 seconds, active pages poll over HTTP every 5 seconds and
retry the subscription every 30 seconds until live data arrives. If both transports fail, the deploy
detail page reports that it cannot verify the status.
An empty detail lookup starts an inclusion watch even when pending tracking is
off or the deploy has already left the buffer. The watch stops after three
minutes. Select **Check again** to resume.
Transfers, bonds and blocks supply their own `token_decimals`, so historical
8-decimal rows and 18-decimal rows display with their original units. Missing
historical metadata retains the legacy 8-decimal interpretation.

Deploy fees use the same units. The transaction page shows
`phlo_cost × phlo_price` atomic units converted with the including block's
`token_decimals`, keeps the raw phlo counters visible, and shows
`phlo_limit × phlo_price` as the precharge that the node refunds down to the
executed cost. A pending deploy has no executed cost yet and shows no fee.

Wallet balances read `nativeTokenDecimals` from the node's `/api/status` and accept
both legacy `ExprInt` and BigInt `ExprBigInt` responses. For older nodes without
metadata, the build-time `REACT_APP_NATIVE_TOKEN_DECIMALS` fallback defaults to 18.
Docker builds accept the same build argument. Changing a display setting does not
rescale tokens or upgrade a chain's denomination.

Validation: `CI=true npm test -- --watchAll=false --runInBand`,
`npx tsc --noEmit`, `npm run lint`, and `npm run build`. The suite currently
has 502 tests in 41 suites.
The `Tests` workflow runs these checks on pull requests to `dev` and `main` and
on pushes to `dev`. Its build runs with `CI=true`, so a lint warning fails the
check. The Docker build does not set `CI`; run `CI=true npm run build` locally
to see the same result.

### Transaction tab totals

The Transactions page loads its rows independently of the tab totals.
With the updated Indexer `metrics-cron` script, all four totals come from
one [snapshot](API_REFERENCE.md#indexer_state) refreshed every three minutes.
Hover over a tab or check the footer for the exact count and its timestamp.
The list can contain newer transactions.

Older deployments continue to work. Explorer uses live aggregates if the
snapshot is missing, invalid, over six minutes old or inconsistent with the
page boundary. Search counts always use the selected filters.

### GraphQL schema compatibility

`npm run validate:graphql -- <hasura-graphql-endpoint>` checks every GraphQL
operation under `src/` against the schema that Hasura exposes to the public role.
The check reports unknown fields, wrong argument and variable types, and
aggregates that the public role cannot read. It does not run the queries.

`GetBlockSize` probes the optional `blocks.block_size` field. `GetHeightCounts`
probes the optional public `blocks_aggregate` root field. Both operations stay
discoverable, so a schema that exposes them validates the full documents. On an
older schema the validator skips only the documented unknown-field errors and
reports them as skips. Pass `--require-optional-fields` to make a skip fail:

```bash
npm run validate:graphql -- https://explorer.asi-chain.singularitynet.dev/v1/graphql --require-optional-fields
```

The `GraphQL Schema` workflow runs on pull requests to `dev`, on pushes to
`dev` and once a day. Validation requires a migrated PostgreSQL database and
Hasura with the [public permissions](#start-explorer-frontend) applied.
By default, the workflow uses the Rust indexer's `dev` branch for the migrations,
Hasura Compose service and initialization script. A manual run can use
`indexer_ref` to select another branch, tag or commit and
set `require_block_size` to make the paired schema check strict, including
`blocks.block_size` and the public aggregate permissions.






