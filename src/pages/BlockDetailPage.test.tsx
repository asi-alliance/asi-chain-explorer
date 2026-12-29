import React from 'react';
import {
  ApolloClient,
  ApolloLink,
  ApolloProvider,
  InMemoryCache,
  Observable,
} from '@apollo/client';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'react-toastify';
import BlockDetailPage from './BlockDetailPage';
import { Deployment } from '../types';

jest.mock('react-toastify', () => ({ toast: { success: jest.fn() } }));
const mockToastSuccess = toast.success as jest.Mock;

jest.mock('react-router-dom', () => {
  Object.assign(global, { TextEncoder: require('util').TextEncoder });
  // CRA's Jest resolver predates react-router-dom's react-router/dom export.
  return jest.requireActual('react-router');
});

const hashes = ['a'.repeat(64), 'b'.repeat(64)];
const blocks = hashes.map((block_hash, index) => ({
  __typename: 'blocks',
  block_number: '72418',
  block_hash,
  proposer: `04${String(index).repeat(64)}`,
  timestamp: String(Date.now() - 60_000 - index * 1_000),
  deployment_count: 2,
  block_size: 2048,
  finalization_status: 'finalized',
  parent_links: [] as Array<{
    parent_hash: string;
    parent_index: number;
    parent_block?: { block_hash: string; block_number: string } | null;
  }>,
  child_links: [] as Array<{
    block_hash: string;
    parent_index: number;
    child_block?: { block_hash: string; block_number: string } | null;
  }>,
  state_hash: null,
  pre_state_hash: null,
  state_root_hash: null,
  bonds_map: null,
  token_decimals: 8,
  fault_tolerance: 0.33,
  justifications: [],
  seq_num: 0,
  shard_id: 'root',
  sig: null,
  sig_algorithm: 'secp256k1',
  version: 1,
  extra_bytes: '',
  created_at: new Date().toISOString(),
  deployments: [],
}));

function renderHeightWith(link: ApolloLink, path = '/height/72418') {
  const client = new ApolloClient({ cache: new InMemoryCache(), link });
  return render(
    <ApolloProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/height/:height" element={<BlockDetailPage />} />
          <Route path="/" element={<p>home</p>} />
        </Routes>
      </MemoryRouter>
    </ApolloProvider>,
  );
}

function renderHeight() {
  return renderHeightWith(
    new ApolloLink((operation) => {
      if (operation.operationName === 'GetLatestHeight') {
        return Observable.of({
          data: { blocks: [{ block_number: '72420', block_hash: 'c'.repeat(64) }] },
        });
      }
      if (operation.operationName === 'GetBlockSize') {
        return Observable.of({ data: { blocks: [{ block_hash: hashes[0], block_size: '2048' }] } });
      }
      if (operation.operationName === 'GetHeightCounts') {
        return Observable.of({
          data: {
            height_total: { aggregate: { count: 2 } },
            height_finalized: { aggregate: { count: 2 } },
            deployment_total: { aggregate: { count: 0 } },
          },
        });
      }
      if (operation.operationName === 'GetHeightDeployments') {
        return Observable.of({ data: { deployments: [] } });
      }
      expect(operation.operationName).toBe('GetBlocksAtHeight');
      return Observable.of({ data: { blocks } });
    }),
  );
}

type DeploymentFixture = Deployment & {
  __typename: 'deployments';
  seq_num?: number | null;
  shard_id?: string | null;
};

function deployment(overrides: Partial<DeploymentFixture> = {}): DeploymentFixture {
  return {
    __typename: 'deployments',
    deploy_id: 'a'.repeat(130),
    deployer: `04${'1'.repeat(128)}`,
    term: 'Nil',
    timestamp: Date.now() - 30_000,
    deployment_type: 'Contract Deployment',
    phlo_cost: '1',
    phlo_price: '1',
    phlo_limit: '1000000',
    valid_after_block_number: 0,
    status: 'included',
    block_number: 72418,
    block_hash: hashes[0],
    seq_num: 1,
    shard_id: 'root',
    sig: 'sig',
    sig_algorithm: 'secp256k1',
    errored: false,
    error_message: '',
    created_at: new Date().toISOString(),
    transfers: [],
    ...overrides,
  };
}

function renderBlockWithDeployments(deployments: DeploymentFixture[], heightTotal = 1) {
  const block = { ...blocks[0], deployments };
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink((operation) => {
      if (operation.operationName === 'GetLatestHeight') {
        return Observable.of({
          data: { blocks: [{ block_number: '72420', block_hash: 'c'.repeat(64) }] },
        });
      }
      if (operation.operationName === 'GetBlockSize') {
        return Observable.of({
          data: { blocks: [{ block_hash: block.block_hash, block_size: block.block_size }] },
        });
      }
      if (operation.operationName === 'GetHeightCounts') {
        return Observable.of({
          data: {
            height_total: { aggregate: { count: heightTotal } },
            height_finalized: { aggregate: { count: heightTotal } },
          },
        });
      }
      if (operation.operationName === 'GetBlocksAtHeight') {
        return Observable.of({ data: { blocks: [block] } });
      }
      if (operation.operationName === 'GetBlockDeployments') {
        const deployments = block.deployments || [];
        return Observable.of({
          data: {
            deployments,
            deployments_aggregate: { aggregate: { count: deployments.length } },
          },
        });
      }
      expect(operation.operationName).toBe('GetBlockDetails');
      return Observable.of({ data: { blocks: [block] } });
    }),
  });
  return render(
    <ApolloProvider client={client}>
      <MemoryRouter initialEntries={[`/block/hash/${hashes[0]}`]}>
        <Routes>
          <Route path="/block/hash/:blockHash" element={<BlockDetailPage />} />
          <Route path="/" element={<p>home</p>} />
        </Routes>
      </MemoryRouter>
    </ApolloProvider>,
  );
}

test('shows one height overview with all siblings instead of an arbitrary first block', async () => {
  renderHeight();

  expect(await screen.findByRole('heading', { name: '#72418' })).toBeInTheDocument();
  expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toHaveTextContent('Blocks');
  expect(screen.getByText('2 sibling blocks')).toBeInTheDocument();
  expect(screen.getByText('2 of 2')).toBeInTheDocument();
  expect(screen.getAllByText('Confirmed').length).toBeGreaterThan(0);
  expect(screen.queryByText(/main chain|orphaned|merged into|tip/i)).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Back to home/ })).toHaveAttribute('href', '/');
  expect(await screen.findByRole('link', { name: /Height #72417/ })).toHaveAttribute(
    'href',
    '/height/72417',
  );
  expect(await screen.findByRole('link', { name: /Height #72419/ })).toHaveAttribute(
    'href',
    '/height/72419',
  );
  expect(screen.queryByText('Block Details')).not.toBeInTheDocument();

  const siblingLinks = screen.getAllByRole('link', { name: /Open block/ });
  expect(siblingLinks.map((link) => link.getAttribute('href'))).toEqual(
    hashes.map((hash) => `/block/hash/${hash}`),
  );
});

test('copies the height and each sibling hash with feedback', async () => {
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  mockToastSuccess.mockClear();
  renderHeight();

  await screen.findByRole('heading', { name: '#72418' });
  expect(screen.getByText('2 sibling blocks')).toHaveAttribute(
    'title',
    'A DAG height can contain multiple sibling blocks',
  );

  fireEvent.click(screen.getByRole('button', { name: 'Copy height 72418' }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('72418'));
  expect(mockToastSuccess).toHaveBeenCalledWith('Copied height 72418');

  const siblingCopies = screen.getAllByRole('button', { name: /Copy block hash/ });
  expect(siblingCopies).toHaveLength(2);
  fireEvent.click(siblingCopies[0]);
  await waitFor(() => expect(writeText).toHaveBeenCalledWith(hashes[0]));
  expect(mockToastSuccess).toHaveBeenCalledWith('Block hash copied');
  expect(screen.getAllByRole('link', { name: /Open block/ })).toHaveLength(2);
});

test('shows the height overview when the height has a single sibling', async () => {
  renderHeightWith(
    new ApolloLink((operation) => {
      if (operation.operationName === 'GetLatestHeight') {
        return Observable.of({
          data: { blocks: [{ block_number: '72420', block_hash: 'c'.repeat(64) }] },
        });
      }
      if (operation.operationName === 'GetHeightCounts') {
        return Observable.of({
          data: {
            height_total: { aggregate: { count: 1 } },
            height_finalized: { aggregate: { count: 1 } },
          },
        });
      }
      return Observable.of({ data: { blocks: [blocks[0]] } });
    }),
  );

  expect(await screen.findByRole('heading', { name: '#72418' })).toBeInTheDocument();
  expect(screen.getByText('1 sibling block')).toBeInTheDocument();
  expect(screen.queryByText('Block Details')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Open block/ })).toHaveAttribute(
    'href',
    `/block/hash/${hashes[0]}`,
  );
});

test('applies the finalization filter before the sibling limit and uses aggregate totals', async () => {
  const finalized = {
    ...blocks[0],
    block_hash: 'finalized-block',
    finalization_status: 'finalized',
    deployments: [],
  };
  let seenFilter: any;
  renderHeightWith(
    new ApolloLink((operation) => {
      if (operation.operationName === 'GetLatestHeight') {
        return Observable.of({
          data: { blocks: [{ block_number: '72420', block_hash: 'c'.repeat(64) }] },
        });
      }
      if (operation.operationName === 'GetBlockSize') {
        return Observable.of({
          data: { blocks: [{ block_hash: 'finalized-block', block_size: '2048' }] },
        });
      }
      if (operation.operationName === 'GetHeightCounts') {
        return Observable.of({
          data: {
            height_total: { aggregate: { count: 101 } },
            height_finalized: { aggregate: { count: 1 } },
            deployment_total: { aggregate: { count: 0 } },
          },
        });
      }
      if (operation.operationName === 'GetHeightDeployments') {
        return Observable.of({ data: { deployments: [] } });
      }
      seenFilter = operation.variables.filter;
      return Observable.of({
        data: {
          blocks: [finalized],
        },
      });
    }),
    '/height/72418?status=finalized',
  );

  expect(await screen.findByRole('heading', { name: '#72418' })).toBeInTheDocument();
  expect(seenFilter).toEqual({
    block_number: { _eq: '72418' },
    finalization_status: { _eq: 'finalized' },
  });
  expect(screen.getByText('101 sibling blocks')).toBeInTheDocument();
  expect(screen.getByText('1 of 101')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Open block/ })).toHaveAttribute(
    'href',
    '/block/hash/finalized-block',
  );
});

test('falls back to the loaded siblings when height aggregates are unavailable', async () => {
  renderHeightWith(
    new ApolloLink((operation) => {
      if (operation.operationName === 'GetLatestHeight') {
        return Observable.of({
          data: { blocks: [{ block_number: '72420', block_hash: 'c'.repeat(64) }] },
        });
      }
      if (operation.operationName === 'GetBlockSize') {
        return Observable.of({ data: { blocks: [] } });
      }
      if (operation.operationName === 'GetHeightCounts') {
        return Observable.of({ errors: [{ message: 'blocks_aggregate is not available' }] });
      }
      if (operation.operationName === 'GetHeightDeployments') {
        return Observable.of({ data: { deployments: [] } });
      }
      return Observable.of({ data: { blocks } });
    }),
  );

  expect(await screen.findByRole('heading', { name: '#72418' })).toBeInTheDocument();
  expect(screen.getByText('2 sibling blocks')).toBeInTheDocument();
  expect(screen.getByText('2 of 2')).toBeInTheDocument();
});

test('shows a loading skeleton for a height or block', () => {
  renderHeightWith(
    new ApolloLink((operation) => {
      if (operation.operationName === 'GetLatestHeight')
        return Observable.of({ data: { blocks: [] } });
      return new Observable(() => {});
    }),
  );

  expect(screen.getByRole('status', { name: 'Loading block details' })).toBeInTheDocument();
});

test('shows a retryable error when block details fail to load', async () => {
  renderHeightWith(
    new ApolloLink((operation) => {
      if (operation.operationName === 'GetLatestHeight')
        return Observable.of({ data: { blocks: [] } });
      return Observable.of({ errors: [{ message: 'height failed' }] });
    }),
  );

  expect(
    await screen.findByRole('heading', { name: 'Block details unavailable' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Retry/ })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Back to home/ })).toHaveAttribute('href', '/');
});

test('keeps block metadata off deployment rows and renders block sequence zero', async () => {
  renderBlockWithDeployments([
    deployment({
      deploy_id: 'a'.repeat(130),
      deployment_type: 'Indexed deployment',
      seq_num: 7,
      shard_id: 'root',
    }),
  ]);

  expect(await screen.findByRole('heading', { name: 'DAG neighbourhood' })).toBeInTheDocument();
  expect(screen.getByText('Sequence Number').nextElementSibling).toHaveTextContent('0');
  expect(screen.getByText('Shard ID').nextElementSibling).toHaveTextContent('root');
  expect(screen.getByText('Block Size').nextElementSibling).toHaveTextContent('2.05 KB');

  const row = (await screen.findByRole('link', { name: 'a'.repeat(130) })).closest(
    'tr',
  ) as HTMLElement;
  expect(within(row).queryByText('Sequence')).not.toBeInTheDocument();
  expect(within(row).queryByText('Shard ID')).not.toBeInTheDocument();
  expect(within(row).getByRole('link', { name: 'a'.repeat(130) })).toHaveAttribute(
    'href',
    `/transaction/${'a'.repeat(130)}`,
  );
});

test('renders Valid After Block only when the indexer has a value, including zero', async () => {
  renderBlockWithDeployments([
    deployment({ deploy_id: 'a'.repeat(130), valid_after_block_number: null }),
    deployment({ deploy_id: 'b'.repeat(130), valid_after_block_number: 0 }),
  ]);

  expect(await screen.findByRole('heading', { name: 'DAG neighbourhood' })).toBeInTheDocument();
  const rows = (await screen.findAllByRole('link', { name: /^(a|b){130}$/ })).map(
    (link) => link.closest('tr') as HTMLElement,
  );

  expect(within(rows[0]).queryByText(/Valid After Block/)).not.toBeInTheDocument();
  expect(within(rows[1]).getByText('Valid After Block 0')).toBeInTheDocument();
});

test('lists transactions recorded in any sibling at the height', async () => {
  const transactionId = 't'.repeat(130);
  const transfer = {
    __typename: 'transfers',
    id: 50,
    deploy_id: transactionId,
    from_address: '1111from',
    to_address: '1111to',
    amount_asi: '100',
    status: 'success',
    created_at: new Date().toISOString(),
  };
  const withDeploy = {
    ...blocks[1],
    deployments: [
      deployment({
        deploy_id: transactionId,
        deployment_type: 'asi_transfer',
        transfers: [transfer],
      }),
    ],
  };
  renderHeightWith(
    new ApolloLink((operation) => {
      if (operation.operationName === 'GetLatestHeight') {
        return Observable.of({
          data: { blocks: [{ block_number: '72420', block_hash: 'c'.repeat(64) }] },
        });
      }
      if (operation.operationName === 'GetHeightCounts') {
        return Observable.of({
          data: {
            height_total: { aggregate: { count: 2 } },
            height_finalized: { aggregate: { count: 2 } },
            deployment_total: { aggregate: { count: 1 } },
          },
        });
      }
      if (operation.operationName === 'GetHeightDeployments') {
        return Observable.of({
          data: {
            deployments: [
              deployment({
                deploy_id: transactionId,
                deployment_type: 'asi_transfer',
                transfers: [transfer],
                block_hash: blocks[1].block_hash,
                block_number: Number(blocks[1].block_number),
              }),
            ],
          },
        });
      }
      if (operation.operationName === 'GetBlocksAtHeight') {
        return Observable.of({ data: { blocks: [blocks[0], withDeploy] } });
      }
      return Observable.of({ data: {} });
    }),
  );

  expect(
    await screen.findByRole('heading', { name: 'Transactions at this height' }),
  ).toBeInTheDocument();
  expect(screen.getByText('1 deployment')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '100 ASI' })).toHaveAttribute(
    'href',
    `/transaction/${transactionId}`,
  );
});

test('explains that a block with no deployments is one of several siblings', async () => {
  renderBlockWithDeployments([], 3);

  expect(await screen.findByRole('heading', { name: 'DAG neighbourhood' })).toBeInTheDocument();
  const notice = screen.getByRole('status');
  expect(notice).toHaveTextContent('one of 3 sibling blocks at height #72418');
  expect(
    within(notice).getByRole('link', { name: 'View all blocks at this height' }),
  ).toHaveAttribute('href', '/height/72418');
});

test('links the proposer to validators with a compact key', async () => {
  renderBlockWithDeployments([]);
  const proposer = blocks[0].proposer;

  const link = await screen.findByRole('link', {
    name: `View validators for proposer ${proposer}`,
  });

  expect(link).toHaveAttribute('href', '/validators');
  expect(link).toHaveAttribute('title', proposer);
  expect(link).toHaveTextContent(`${proposer.slice(0, 8)}…${proposer.slice(-8)}`);
});

test('loads more sibling blocks and shows the real height total', async () => {
  const third = { ...blocks[0], block_hash: 'c'.repeat(64) };
  renderHeightWith(
    new ApolloLink((operation) => {
      if (operation.operationName === 'GetLatestHeight') {
        return Observable.of({
          data: { blocks: [{ block_number: '72420', block_hash: 'd'.repeat(64) }] },
        });
      }
      if (operation.operationName === 'GetHeightCounts') {
        return Observable.of({
          data: {
            height_total: { aggregate: { count: 3 } },
            height_finalized: { aggregate: { count: 3 } },
            deployment_total: { aggregate: { count: 0 } },
          },
        });
      }
      if (operation.operationName === 'GetHeightDeployments') {
        return Observable.of({ data: { deployments: [] } });
      }
      if (operation.operationName === 'GetBlocksAtHeight') {
        return Observable.of({
          data: { blocks: operation.variables.offset === 0 ? blocks : [third] },
        });
      }
      return Observable.of({ data: {} });
    }),
  );

  expect(await screen.findByText('Showing 2 of 3 blocks at this height.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Load more siblings' }));

  expect(await screen.findByText('Showing 3 of 3 blocks at this height.')).toBeInTheDocument();
  expect(screen.getAllByRole('link', { name: /Open block/ })).toHaveLength(3);
});

test('loads more transactions and shows the real deployment total', async () => {
  const offsets: number[] = [];
  const rows = Array.from({ length: 50 }, (_, index) => deployment({ deploy_id: `d${index}` }));
  const extra = deployment({ deploy_id: 'extra' });
  renderHeightWith(
    new ApolloLink((operation) => {
      if (operation.operationName === 'GetLatestHeight') {
        return Observable.of({
          data: { blocks: [{ block_number: '72420', block_hash: 'd'.repeat(64) }] },
        });
      }
      if (operation.operationName === 'GetHeightCounts') {
        return Observable.of({
          data: {
            height_total: { aggregate: { count: 2 } },
            height_finalized: { aggregate: { count: 2 } },
            deployment_total: { aggregate: { count: 51 } },
          },
        });
      }
      if (operation.operationName === 'GetHeightDeployments') {
        offsets.push(operation.variables.offset);
        const all = [...rows, extra];
        return Observable.of({
          data: {
            deployments: all.slice(
              operation.variables.offset,
              operation.variables.offset + operation.variables.limit,
            ),
          },
        });
      }
      if (operation.operationName === 'GetBlocksAtHeight') {
        return Observable.of({ data: { blocks } });
      }
      return Observable.of({ data: {} });
    }),
  );

  expect(await screen.findByText('Showing 50 of 51 deployments.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Load more transactions' }));

  expect(await screen.findByText('Showing 51 of 51 deployments.')).toBeInTheDocument();
  expect(offsets).toEqual([0, 50]);
  expect(screen.getAllByRole('link', { name: 'Deployment' })).toHaveLength(51);
});

test('copies the full proposer key from Block Details', async () => {
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  mockToastSuccess.mockClear();
  renderBlockWithDeployments([]);

  fireEvent.click(await screen.findByRole('button', { name: 'Copy proposer' }));

  await waitFor(() => expect(writeText).toHaveBeenCalledWith(blocks[0].proposer));
  expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
});

test('keeps the height copy on the summary card without repeating the row', async () => {
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  renderBlockWithDeployments([]);

  const attributes = (await screen.findByRole('heading', { name: 'Attributes' })).closest(
    'section',
  ) as HTMLElement;
  expect(within(attributes).getByText('Height')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Copy height' }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith(String(blocks[0].block_number)));
});

test('shows hash-page crumbs, status chips, DAG nodes, and deploy tabs without main-chain labels', async () => {
  const parentHash = 'p'.repeat(64);
  const block = {
    ...blocks[0],
    finalization_status: 'unfinalized',
    parent_links: [
      {
        parent_hash: parentHash,
        parent_index: 0,
        parent_block: { block_hash: parentHash, block_number: '72417' },
      },
    ],
    child_links: [
      {
        block_hash: 'c'.repeat(64),
        parent_index: 0,
        child_block: { block_hash: 'c'.repeat(64), block_number: '72419' },
      },
    ],
    deployments: [
      deployment({ deploy_id: 'u'.repeat(130), deployment_type: 'asi_transfer' }),
      deployment({ deploy_id: 's'.repeat(130), deployment_type: 'validator_operation' }),
      deployment({
        deploy_id: 'f'.repeat(130),
        deployment_type: 'smart_contract',
        errored: true,
        error_message: 'boom',
      }),
    ],
  };
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink((operation) => {
      if (operation.operationName === 'GetLatestHeight') {
        return Observable.of({
          data: { blocks: [{ block_number: '72420', block_hash: 'd'.repeat(64) }] },
        });
      }
      if (operation.operationName === 'GetBlockSize') {
        return Observable.of({
          data: { blocks: [{ block_hash: block.block_hash, block_size: block.block_size }] },
        });
      }
      if (operation.operationName === 'GetHeightCounts') {
        return Observable.of({
          data: {
            height_total: { aggregate: { count: 2 } },
            height_finalized: { aggregate: { count: 1 } },
          },
        });
      }
      if (operation.operationName === 'GetBlocksAtHeight') {
        return Observable.of({ data: { blocks: [block, blocks[1]] } });
      }
      if (operation.operationName === 'GetBlockDeployments') {
        const deployments = block.deployments || [];
        return Observable.of({
          data: {
            deployments,
            deployments_aggregate: { aggregate: { count: deployments.length } },
          },
        });
      }
      expect(operation.operationName).toBe('GetBlockDetails');
      return Observable.of({ data: { blocks: [block] } });
    }),
  });
  render(
    <ApolloProvider client={client}>
      <MemoryRouter initialEntries={[`/block/hash/${hashes[0]}`]}>
        <Routes>
          <Route path="/block/hash/:blockHash" element={<BlockDetailPage />} />
          <Route path="/height/:height" element={<p>height</p>} />
        </Routes>
      </MemoryRouter>
    </ApolloProvider>,
  );

  expect(await screen.findByRole('heading', { name: 'DAG neighbourhood' })).toBeInTheDocument();
  expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toHaveTextContent('Blocks');
  expect(screen.getByText('Unfinalized')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '2 siblings' })).toHaveAttribute('href', '/height/72418');
  expect(screen.getByTitle(parentHash)).toHaveAttribute('href', `/block/hash/${parentHash}`);
  expect(await screen.findByRole('tab', { name: 'Deploys (1)' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'System (1)' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'Rejected (1)' }));
  expect(screen.getByText('boom')).toBeInTheDocument();
  expect(screen.queryByText(/main chain|orphaned|merged into/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/Clique Oracle|Open height in DAG/i)).not.toBeInTheDocument();
});

function neighbour(hash: string, height: string, parentIndex: number) {
  return {
    parent_hash: hash,
    parent_index: parentIndex,
    block_hash: hash,
    parent_block: { block_hash: hash, block_number: height },
    child_block: { block_hash: hash, block_number: height },
  };
}

function renderCustomBlock(block: (typeof blocks)[0], heightTotal = 1) {
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink((operation) => {
      if (operation.operationName === 'GetLatestHeight') {
        return Observable.of({
          data: { blocks: [{ block_number: '72420', block_hash: 'd'.repeat(64) }] },
        });
      }
      if (operation.operationName === 'GetBlockSize') {
        return Observable.of({
          data: { blocks: [{ block_hash: block.block_hash, block_size: block.block_size }] },
        });
      }
      if (operation.operationName === 'GetHeightCounts') {
        return Observable.of({
          data: {
            height_total: { aggregate: { count: heightTotal } },
            height_finalized: { aggregate: { count: heightTotal } },
          },
        });
      }
      if (operation.operationName === 'GetBlocksAtHeight') {
        return Observable.of({ data: { blocks: [block] } });
      }
      if (operation.operationName === 'GetBlockDeployments') {
        const deployments = block.deployments || [];
        return Observable.of({
          data: {
            deployments,
            deployments_aggregate: { aggregate: { count: deployments.length } },
          },
        });
      }
      expect(operation.operationName).toBe('GetBlockDetails');
      return Observable.of({ data: { blocks: [block] } });
    }),
  });
  return render(
    <ApolloProvider client={client}>
      <MemoryRouter initialEntries={[`/block/hash/${block.block_hash}`]}>
        <Routes>
          <Route path="/block/hash/:blockHash" element={<BlockDetailPage />} />
        </Routes>
      </MemoryRouter>
    </ApolloProvider>,
  );
}

test('expands DAG parents and children beyond the first three nodes', async () => {
  const parentHashes = ['1', '2', '3', '4'].map((digit) => digit.repeat(64));
  const childHashes = ['5', '6', '7', '8'].map((digit) => digit.repeat(64));
  renderCustomBlock({
    ...blocks[0],
    parent_links: parentHashes.map((hash, index) => neighbour(hash, '72417', index)),
    child_links: childHashes.map((hash, index) => neighbour(hash, '72419', index)),
  });

  expect(await screen.findByRole('heading', { name: 'DAG neighbourhood' })).toBeInTheDocument();
  expect(screen.getByTitle(parentHashes[0])).toBeInTheDocument();
  expect(screen.getByTitle(parentHashes[2])).toBeInTheDocument();
  expect(screen.queryByTitle(parentHashes[3])).not.toBeInTheDocument();
  expect(screen.queryByTitle(childHashes[3])).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Show all 4 parents' }));
  expect(screen.getByRole('tab', { name: 'Parents (4)' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByTitle(parentHashes[3])).toHaveAttribute(
    'href',
    `/block/hash/${parentHashes[3]}`,
  );

  fireEvent.click(screen.getByRole('button', { name: 'Show all 4 children' }));
  expect(screen.getByRole('tab', { name: 'Children (4)' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(screen.getByTitle(childHashes[3])).toHaveAttribute(
    'href',
    `/block/hash/${childHashes[3]}`,
  );
});

test('keeps an unindexed parent clickable and shows unknown height', async () => {
  const missingParent = 'e'.repeat(64);
  renderCustomBlock({
    ...blocks[0],
    parent_links: [
      {
        parent_hash: missingParent,
        parent_index: 0,
        parent_block: null,
      },
    ],
  });

  expect(await screen.findByRole('heading', { name: 'DAG neighbourhood' })).toBeInTheDocument();
  expect(screen.getByTitle(missingParent)).toHaveAttribute('href', `/block/hash/${missingParent}`);
  expect(screen.getByText('Height unknown')).toBeInTheDocument();
});

test('shows lifecycle steps with indexer time and without an invented confirmed time', async () => {
  renderCustomBlock({ ...blocks[0], finalization_status: 'finalized' });

  const lifecycle = (await screen.findByRole('heading', { name: 'Lifecycle' })).closest(
    'section',
  ) as HTMLElement;
  expect(within(lifecycle).getByText('Proposed')).toBeInTheDocument();
  expect(within(lifecycle).getByText('Accepted into DAG')).toBeInTheDocument();
  expect(within(lifecycle).getByText('Confirmed')).toBeInTheDocument();
  expect(within(lifecycle).getAllByText('Time not recorded')).toHaveLength(1);
});

test('omits the Confirmed lifecycle step while the block is still unfinalized', async () => {
  renderCustomBlock({ ...blocks[0], finalization_status: 'unfinalized' });

  const lifecycle = (await screen.findByRole('heading', { name: 'Lifecycle' })).closest(
    'section',
  ) as HTMLElement;
  expect(within(lifecycle).getByText('Accepted into DAG')).toBeInTheDocument();
  expect(within(lifecycle).queryByText('Confirmed')).not.toBeInTheDocument();
  expect(within(lifecycle).queryByText('Time not recorded')).not.toBeInTheDocument();
  expect(screen.getByText('Unfinalized')).toBeInTheDocument();
});

test('labels unfinalized height siblings as Unfinalized', async () => {
  renderHeightWith(
    new ApolloLink((operation) => {
      if (operation.operationName === 'GetLatestHeight') {
        return Observable.of({
          data: { blocks: [{ block_number: '72420', block_hash: 'c'.repeat(64) }] },
        });
      }
      if (operation.operationName === 'GetHeightCounts') {
        return Observable.of({
          data: {
            height_total: { aggregate: { count: 2 } },
            height_finalized: { aggregate: { count: 0 } },
            deployment_total: { aggregate: { count: 0 } },
          },
        });
      }
      if (operation.operationName === 'GetHeightDeployments') {
        return Observable.of({ data: { deployments: [] } });
      }
      return Observable.of({
        data: {
          blocks: blocks.map((block) => ({ ...block, finalization_status: 'unfinalized' })),
        },
      });
    }),
  );

  expect(await screen.findByRole('heading', { name: '#72418' })).toBeInTheDocument();
  const siblingCards = screen.getAllByRole('link', { name: /Open block/ });
  expect(siblingCards).toHaveLength(2);
  siblingCards.forEach((card) => {
    expect(within(card).getByText('Unfinalized')).toBeInTheDocument();
  });
  expect(screen.queryByText(/main chain|orphaned|merged into|tip/i)).not.toBeInTheDocument();
});
