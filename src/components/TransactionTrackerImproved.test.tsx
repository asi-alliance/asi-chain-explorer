import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useLazyQuery, useQuery } from '@apollo/client';
import { print } from 'graphql';
import TransactionTrackerImproved from './TransactionTrackerImproved';

jest.mock('@apollo/client', () => ({
  ...jest.requireActual('@apollo/client'),
  useQuery: jest.fn(),
  useLazyQuery: jest.fn(),
}));
jest.mock('react-router-dom', () => {
  Object.assign(global, { TextEncoder: require('util').TextEncoder });
  // CRA's Jest resolver predates react-router-dom's react-router/dom export.
  return jest.requireActual('react-router');
});

function LocationProbe() {
  const location = useLocation();
  return <span data-testid="location">{location.pathname + location.search}</span>;
}

function HistoryBack() {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate(-1)}>History back</button>;
}

const deployments = Array.from({ length: 20 }, (_, index) => ({
  __typename: 'deployments',
  deploy_id: `deploy-${index}`,
  deployer: '04' + 'ab'.repeat(32),
  deployer_address: '1111' + 'a'.repeat(40),
  term: 'Nil',
  timestamp: String(1762770000000 - index * 1000),
  deployment_type: 'contract_call',
  phlo_cost: '1',
  phlo_price: '1',
  phlo_limit: '1',
  status: 'included',
  block_number: String(2048 - index),
  errored: false,
  error_message: null,
}));

const queryCalls: Array<{ name: string; variables: any; pollInterval?: number }> = [];

beforeEach(() => {
  queryCalls.length = 0;
  (useQuery as jest.Mock).mockImplementation((query, options) => {
    const name = query.definitions?.[0]?.name?.value;
    queryCalls.push({ name, variables: options?.variables, pollInterval: options?.pollInterval });
    if (name === 'GetTransactionCounts') {
      return {
        data: {
          deployments_aggregate: { aggregate: { count: 51 } },
          contract_deployments: { aggregate: { count: 30 } },
          other_deployments: { aggregate: { count: 10 } },
          transfers_aggregate: { aggregate: { count: 21 } },
        },
        loading: false,
      };
    }
    return { data: { deployments, transfers: [] }, loading: false };
  });
  (useLazyQuery as jest.Mock).mockReturnValue([jest.fn(), { data: undefined, loading: false }]);
});

afterEach(() => {
  jest.clearAllMocks();
});

function countOptions(name: string) {
  return (useQuery as jest.Mock).mock.calls
    .filter(([query]) => query.definitions[0].name.value === name)
    .pop()?.[1];
}

function mockCountSnapshot(result: object) {
  const original = (useQuery as jest.Mock).getMockImplementation()!;
  (useQuery as jest.Mock).mockImplementation((query, options) => {
    const name = query.definitions[0].name.value;
    if (name === 'GetTransactionCountSnapshot') return result;
    if (name === 'GetPaginatedTransactions') {
      const extra = { ...deployments[0], deploy_id: 'extra', block_number: '9999' };
      return { data: { deployments: [...deployments, extra], transfers: [] }, loading: false };
    }
    return original(query, options);
  });
}

function cachedCounts(deploys: number, age = 0) {
  const value = JSON.stringify({
    as_of_ms: Date.now() - age, deployments: deploys, contracts: 5, other: 3, transfers: 40,
  });
  return { data: { indexer_state: [{ value }] }, loading: false };
}

test('reads one state key and shows timestamped totals without requesting the aggregates', () => {
  mockCountSnapshot(cachedCounts(125678));
  render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);
  const document = (useQuery as jest.Mock).mock.calls
    .find(([query]) => query.definitions[0].name.value === 'GetTransactionCountSnapshot')[0];
  expect(print(document)).toContain('transaction_counts_v1');
  expect(print(document)).not.toContain('_aggregate');
  expect(countOptions('GetTransactionCounts').skip).toBe(true);
  expect(countOptions('GetTransactionCounts').pollInterval).toBe(0);
  expect(countOptions('GetTransactionCountSnapshot').pollInterval).toBe(60_000);
  expect(screen.getByRole('tab', { name: 'All deploys (125.6K+)' }).title)
    .toMatch(/^All deploys: 125,678 · Counts as of /);
  expect(screen.getByRole('tab', { name: 'ASI transfers (40)' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Other deploys (3)' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Contract deploys (5)' })).toBeInTheDocument();
  expect(screen.getByText(/^Showing 1-20 of 125,678 · Counts as of /)).toBeInTheDocument();
  expect(countOptions('GetPaginatedTransactions').variables.deploymentLimit).toBe(21);
  expect(screen.queryByText(/Block #9999/)).not.toBeInTheDocument();
});

test('keeps the list usable while the snapshot is pending without starting an aggregate query', () => {
  mockCountSnapshot({ loading: true });
  render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);
  expect(countOptions('GetTransactionCounts').skip).toBe(true);
  expect(screen.getByRole('tab', { name: 'All deploys (…)' })).toBeInTheDocument();
  expect(screen.getByText('Showing 1-20 of …')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(countOptions('GetPaginatedTransactions').variables.deploymentOffset).toBe(20);
});

test.each([
  ['empty', { data: { indexer_state: [] } }],
  ['unavailable', { error: new Error('unavailable') }],
  ['malformed', { data: { indexer_state: [{ value: '{' }] } }],
  ['expired', cachedCounts(51, 361_000)],
  ['missing the new next page', cachedCounts(20)],
])('uses live aggregates when the snapshot is %s', (_, result) => {
  mockCountSnapshot(result as object);
  render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);
  expect(countOptions('GetTransactionCounts').skip).toBe(false);
  expect(screen.getByText('Showing 1-20 of 51')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('search skips both unfiltered count queries', () => {
  render(<MemoryRouter initialEntries={['/transactions?q=abc']}><TransactionTrackerImproved /></MemoryRouter>);
  expect(countOptions('GetTransactionCountSnapshot').skip).toBe(true);
  expect(countOptions('GetTransactionCounts').skip).toBe(true);
  expect(countOptions('SearchTransactionCounts').skip).toBe(false);
});

test('shows all, contract, other and ASI transfer tabs with exact counts', () => {
  render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);

  expect(screen.getByRole('tab', { name: 'All deploys (51)' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Contract deploys (30)' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Other deploys (10)' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'ASI transfers (21)' })).toBeInTheDocument();
  expect(
    screen.queryByText(/deploys: .* contract \+ .* with transfers/)
  ).not.toBeInTheDocument();
  expect(screen.queryByText('72 total')).not.toBeInTheDocument();
  expect(screen.getByText('Showing 1-20 of 51')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Export recent deployments as CSV' })).toBeInTheDocument();
});

test('links the deployer address in the transaction list', () => {
  render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);

  const addressLink = screen.getAllByRole('link', { name: /^1111/ })[0];
  expect(addressLink).toHaveAttribute('href', `/address/${'1111' + 'a'.repeat(40)}`);
});

test('keeps the transaction search in the URL', async () => {
  render(
    <MemoryRouter initialEntries={['/transactions']}>
      <TransactionTrackerImproved />
      <LocationProbe />
    </MemoryRouter>
  );

  fireEvent.change(screen.getByPlaceholderText('Search by ID, address, or block hash...'), {
    target: { value: '1111abc' },
  });

  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/transactions?q=1111abc'));
});

test('restores a transaction search from the URL', () => {
  render(
    <MemoryRouter initialEntries={['/transactions?q=1111abc']}>
      <TransactionTrackerImproved />
    </MemoryRouter>
  );

  expect(screen.getByPlaceholderText('Search by ID, address, or block hash...')).toHaveValue('1111abc');
  const searchDocument = (useLazyQuery as jest.Mock).mock.calls[0][0];
  const serialized = JSON.stringify(searchDocument);
  expect(serialized).toContain('deployer_address');
  expect(serialized.slice(serialized.indexOf('contract_deployments'))).toContain('deployer_address');
});

test('queries smart-contract, other-deploy and ASI-transfer counters separately', () => {
  render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);

  const countsDocument = (useQuery as jest.Mock).mock.calls
    .map(([query]) => query)
    .find((query) => query?.definitions?.[0]?.name?.value === 'GetTransactionCounts');
  const query = print(countsDocument);
  expect(query).toContain('contract_deployments: deployments_aggregate');
  expect(query).toContain('other_deployments: deployments_aggregate');
  expect(query).toContain('transfers_aggregate');
  expect(query).toMatch(/deployment_type:\s*\{\s*_eq:\s*"smart_contract"\s*\}/);
  expect(query).toMatch(/_not:\s*\{\s*transfers:\s*\{\s*\}\s*\}/);
  expect(query).not.toContain('transfer_deployments');
  expect(query).not.toContain('asi_transfer');
});

test('keeps list tab switches out of browser history', () => {
  render(
    <MemoryRouter initialEntries={['/', '/transactions']} initialIndex={1}>
      <Routes>
        <Route path="/" element={<p>home</p>} />
        <Route path="/transactions" element={<TransactionTrackerImproved />} />
      </Routes>
      <LocationProbe />
      <HistoryBack />
    </MemoryRouter>
  );

  fireEvent.click(screen.getByRole('tab', { name: 'Contract deploys (30)' }));
  fireEvent.click(screen.getByRole('tab', { name: 'ASI transfers (21)' }));
  expect(screen.getByTestId('location')).toHaveTextContent('/transactions?tab=transfers');

  fireEvent.click(screen.getByRole('button', { name: 'History back' }));
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
});

test('leaves an unverified transfer blank instead of showing a status badge', () => {
  (useQuery as jest.Mock).mockImplementation((query) => {
    const name = query.definitions?.[0]?.name?.value;
    if (name === 'GetTransactionCounts') {
      return {
        data: {
          deployments_aggregate: { aggregate: { count: 1 } },
          contract_deployments: { aggregate: { count: 0 } },
          other_deployments: { aggregate: { count: 0 } },
          transfers_aggregate: { aggregate: { count: 1 } },
        },
        loading: false,
      };
    }
    return {
      data: {
        deployments: [],
        transfers: [{
          id: '77', deploy_id: 'deploy-77', from_address: '1111' + 'a'.repeat(40),
          to_address: '1111' + 'b'.repeat(40), amount_asi: '1.5', status: 'unverified',
          block_number: '2048', created_at: '2026-11-11T00:00:00',
        }],
      },
      loading: false,
    };
  });
  render(<MemoryRouter initialEntries={['/transactions?tab=transfers']}><TransactionTrackerImproved /></MemoryRouter>);

  expect(screen.getByText('Transfer 1.5 ASI')).toBeInTheDocument();
  expect(screen.queryByText('Unverified')).not.toBeInTheDocument();
  expect(screen.queryByRole('img', { name: /^Status:/ })).not.toBeInTheDocument();
});

test('shows the status indicator for a confirmed transfer', () => {
  (useQuery as jest.Mock).mockImplementation((query) => {
    const name = query.definitions?.[0]?.name?.value;
    if (name === 'GetTransactionCounts') {
      return {
        data: {
          deployments_aggregate: { aggregate: { count: 0 } },
          contract_deployments: { aggregate: { count: 0 } },
          other_deployments: { aggregate: { count: 0 } },
          transfers_aggregate: { aggregate: { count: 1 } },
        },
        loading: false,
      };
    }
    return {
      data: {
        deployments: [],
        transfers: [{
          id: '78', deploy_id: 'deploy-78', from_address: '1111' + 'a'.repeat(40),
          to_address: '1111' + 'b'.repeat(40), amount_asi: '2', status: 'success',
          block_number: '2049', created_at: '2026-11-11T00:00:00',
        }],
      },
      loading: false,
    };
  });
  render(<MemoryRouter initialEntries={['/transactions?tab=transfers']}><TransactionTrackerImproved /></MemoryRouter>);

  expect(screen.getByRole('img', { name: 'Status: Success' })).toHaveAttribute('title', 'Success');
});

test('formats large tab counts compactly and keeps exact totals on hover and in the footer', () => {
  (useQuery as jest.Mock).mockImplementation((query) => {
    const name = query.definitions?.[0]?.name?.value;
    if (name === 'GetTransactionCounts') {
      return {
        data: {
          deployments_aggregate: { aggregate: { count: 316565 } },
          contract_deployments: { aggregate: { count: 123638 } },
          other_deployments: { aggregate: { count: 12345 } },
          transfers_aggregate: { aggregate: { count: 192928 } },
        },
        loading: false,
      };
    }
    return { data: { deployments, transfers: [] }, loading: false };
  });
  render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);

  const all = screen.getByRole('tab', { name: 'All deploys (316.5K+)' });
  expect(all).toHaveAttribute('title', 'All deploys: 316,565');
  expect(screen.getByRole('tab', { name: 'Contract deploys (123.6K+)' }))
    .toHaveAttribute('title', 'Contract deploys: 123,638');
  expect(screen.getByRole('tab', { name: 'Other deploys (12.3K+)' }))
    .toHaveAttribute('title', 'Other deploys: 12,345');
  expect(screen.getByRole('tab', { name: 'ASI transfers (192.9K+)' }))
    .toHaveAttribute('title', 'ASI transfers: 192,928');
  expect(screen.getByText('Showing 1-20 of 316,565')).toBeInTheDocument();
  expect(screen.getByText('Page 1 of 15,829')).toBeInTheDocument();
});

test('canary labels the transfers tab as genesis allocations', () => {
  const previous = process.env.REACT_APP_PROTOCOL_PROFILE;
  process.env.REACT_APP_PROTOCOL_PROFILE = 'ca-canary';
  try {
    render(<MemoryRouter initialEntries={['/transactions?tab=transfers']}><TransactionTrackerImproved /></MemoryRouter>);
    expect(screen.getByRole('tab', { name: 'Genesis allocations (21)' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/Initial liquid balances and validator bonds/)).toBeInTheDocument();
  } finally {
    if (previous === undefined) delete process.env.REACT_APP_PROTOCOL_PROFILE;
    else process.env.REACT_APP_PROTOCOL_PROFILE = previous;
  }
});

test('opens the transfers tab from the URL', () => {
  render(<MemoryRouter initialEntries={['/transactions?tab=transfers']}><TransactionTrackerImproved /></MemoryRouter>);

  expect(screen.getByRole('tab', { name: 'ASI transfers (21)' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('tab', { name: 'All deploys (51)' })).toHaveAttribute('aria-selected', 'false');
});

test('filters the contract tab to smart-contract deploys', () => {
  render(<MemoryRouter initialEntries={['/transactions?tab=contract']}><TransactionTrackerImproved /></MemoryRouter>);

  expect(screen.getByRole('tab', { name: 'Contract deploys (30)' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByText('Showing 1-20 of 30')).toBeInTheDocument();

  const paginated = queryCalls.find((call) => call.name === 'GetPaginatedTransactions');
  expect(paginated?.variables.deploymentWhere).toEqual({
    deployment_type: { _eq: 'smart_contract' },
  });
});

test('filters the other tab to non-contract deploys without transfers', () => {
  render(<MemoryRouter initialEntries={['/transactions?tab=other']}><TransactionTrackerImproved /></MemoryRouter>);

  expect(screen.getByRole('tab', { name: 'Other deploys (10)' })).toHaveAttribute('aria-selected', 'true');
  const paginated = queryCalls.find((call) => call.name === 'GetPaginatedTransactions');
  expect(paginated?.variables.deploymentWhere).toEqual({
    _and: [
      { deployment_type: { _neq: 'smart_contract' } },
      { _not: { transfers: {} } },
    ],
  });
});

test('does not filter the all deploys tab', () => {
  render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);

  const paginated = queryCalls.find((call) => call.name === 'GetPaginatedTransactions');
  expect(paginated?.variables.deploymentWhere).toEqual({});
});

test('uses the contract-filtered search stream before its limit', async () => {
  const withTransfer = deployments.slice(0, 30).map((deployment) => ({
    ...deployment,
    transfers: [{ id: 1 }],
  }));
  const contractOnly = {
    ...deployments[0],
    deploy_id: 'contract-only',
    transfers: [],
  };
  (useLazyQuery as jest.Mock).mockReturnValue([
    jest.fn(),
    {
      data: {
        deployments: withTransfer,
        contract_deployments: [contractOnly],
        other_deployments: [],
        transfers: [],
      },
      loading: false,
    },
  ]);
  render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);

  fireEvent.change(screen.getByPlaceholderText('Search by ID, address, or block hash...'), {
    target: { value: 'contract' },
  });
  fireEvent.click(await screen.findByRole('tab', { name: 'Contract deploys (1)' }));

  expect(screen.getByText('1 matching contract deploys')).toBeInTheDocument();
  expect(screen.getByText('Deploy by 04ababab...')).toBeInTheDocument();
});

test('uses the other-deployments search stream before its limit', async () => {
  const otherOnly = {
    ...deployments[0],
    deploy_id: 'registry-only',
    deployment_type: 'registry_lookup',
  };
  (useLazyQuery as jest.Mock).mockReturnValue([
    jest.fn(),
    {
      data: {
        deployments: deployments.slice(0, 30),
        contract_deployments: [],
        other_deployments: [otherOnly],
        transfers: [],
      },
      loading: false,
    },
  ]);
  render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);

  fireEvent.change(screen.getByPlaceholderText('Search by ID, address, or block hash...'), {
    target: { value: 'registry' },
  });
  fireEvent.click(await screen.findByRole('tab', { name: 'Other deploys (1)' }));

  expect(screen.getByText('1 matching other deploys')).toBeInTheDocument();
  expect(screen.getByText('Deploy by 04ababab...')).toBeInTheDocument();
});


test('exposes the transaction tabs as an ARIA tablist and moves with the keyboard', () => {
  render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);

  expect(screen.getByRole('tablist', { name: 'Transaction list tabs' })).toBeInTheDocument();
  expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
    'All deploys (51)',
    'ASI transfers (21)',
    'Contract deploys (30)',
    'Other deploys (10)',
  ]);
  const all = screen.getByRole('tab', { name: 'All deploys (51)' });
  expect(all).toHaveAttribute('aria-selected', 'true');

  fireEvent.keyDown(all, { key: 'ArrowRight' });
  const transfers = screen.getByRole('tab', { name: 'ASI transfers (21)' });
  expect(transfers).toHaveAttribute('aria-selected', 'true');
  expect(transfers).toHaveFocus();

  fireEvent.keyDown(transfers, { key: 'ArrowLeft' });
  expect(screen.getByRole('tab', { name: 'All deploys (51)' })).toHaveAttribute('aria-selected', 'true');
});
test('shows a retryable error instead of an empty transaction list', () => {
  const refetch = jest.fn();
  (useQuery as jest.Mock).mockImplementation((query) => {
    const name = query.definitions?.[0]?.name?.value;
    if (name === 'GetTransactionCounts') {
      return {
        data: {
          deployments_aggregate: { aggregate: { count: 51 } },
          contract_deployments: { aggregate: { count: 30 } },
          other_deployments: { aggregate: { count: 10 } },
          transfers_aggregate: { aggregate: { count: 21 } },
        },
        loading: false,
      };
    }
    return { data: undefined, loading: false, error: new Error('down'), refetch };
  });
  render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);

  expect(screen.getByRole('alert')).toHaveTextContent('Transactions could not be loaded.');
  expect(screen.queryByText('No transactions found')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

test('debounces search count queries while typing', () => {
  jest.useFakeTimers();
  try {
    render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);
    const input = screen.getByPlaceholderText('Search by ID, address, or block hash...');

    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.change(input, { target: { value: 'ab' } });

    const countCalls = () => queryCalls.filter(
      (call) => call.name === 'SearchTransactionCounts' && call.variables?.query === '%ab%'
    );
    expect(countCalls()).toHaveLength(0);

    act(() => { jest.advanceTimersByTime(399); });
    expect(countCalls()).toHaveLength(0);

    act(() => { jest.advanceTimersByTime(1); });
    expect(countCalls().length).toBeGreaterThan(0);
  } finally {
    jest.useRealTimers();
  }
});

test('shows pending search totals during the debounce window', () => {
  jest.useFakeTimers();
  try {
    (useQuery as jest.Mock).mockImplementation((query, options) => {
      const name = query.definitions?.[0]?.name?.value;
      queryCalls.push({ name, variables: options?.variables, pollInterval: options?.pollInterval });
      if (name === 'GetTransactionCounts') {
        return {
          data: {
            deployments_aggregate: { aggregate: { count: 51 } },
            contract_deployments: { aggregate: { count: 30 } },
            other_deployments: { aggregate: { count: 10 } },
            transfers_aggregate: { aggregate: { count: 21 } },
          },
          loading: false,
        };
      }
      if (name === 'SearchTransactionCounts') {
        return {
          data: {
            deployments_aggregate: { aggregate: { count: 120 } },
            contract_deployments_aggregate: { aggregate: { count: 7 } },
            other_deployments_aggregate: { aggregate: { count: 3 } },
            transfers_aggregate: { aggregate: { count: 8 } },
          },
          loading: false,
        };
      }
      return { data: { deployments, transfers: [] }, loading: false };
    });
    render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);

    fireEvent.change(screen.getByPlaceholderText('Search by ID, address, or block hash...'), {
      target: { value: 'ab' },
    });
    expect(screen.getByRole('tab', { name: 'All deploys (…)' })).toBeInTheDocument();

    act(() => { jest.advanceTimersByTime(400); });
    expect(screen.getByRole('tab', { name: 'All deploys (120)' })).toBeInTheDocument();
  } finally {
    jest.useRealTimers();
  }
});

test('polls counts every five minutes and the list only on the live first page', () => {
  render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);
  const poll = (name: string) => {
    const calls = queryCalls.filter((call) => call.name === name);
    return calls.length ? calls[calls.length - 1].pollInterval : undefined;
  };

  expect(poll('GetTransactionCounts')).toBe(300_000);
  expect(poll('GetPaginatedTransactions')).toBe(30_000);

  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(poll('GetPaginatedTransactions')).toBe(0);

  fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
  expect(poll('GetPaginatedTransactions')).toBe(30_000);

  fireEvent.change(screen.getByPlaceholderText('Search by ID, address, or block hash...'), {
    target: { value: 'ab' },
  });
  expect(poll('GetPaginatedTransactions')).toBe(0);
});

test('pauses transaction polling in a hidden tab', () => {
  const visibility = jest.spyOn(document, 'visibilityState', 'get');
  try {
    render(<MemoryRouter initialEntries={['/transactions']}><TransactionTrackerImproved /></MemoryRouter>);
    const poll = (name: string) => {
      const calls = queryCalls.filter((call) => call.name === name);
      return calls.length ? calls[calls.length - 1].pollInterval : undefined;
    };

    visibility.mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(poll('GetTransactionCounts')).toBe(0);
    expect(poll('GetTransactionCountSnapshot')).toBe(0);
    expect(poll('GetPaginatedTransactions')).toBe(0);
  } finally {
    visibility.mockRestore();
  }
});

test('uses aggregate totals for search tabs and the footer', async () => {
  (useQuery as jest.Mock).mockImplementation((query) => {
    const name = query.definitions?.[0]?.name?.value;
    if (name === 'GetTransactionCounts') {
      return {
        data: {
          deployments_aggregate: { aggregate: { count: 51 } },
          contract_deployments: { aggregate: { count: 30 } },
          other_deployments: { aggregate: { count: 10 } },
          transfers_aggregate: { aggregate: { count: 21 } },
        },
        loading: false,
      };
    }
    if (name === 'SearchTransactionCounts') {
      return {
        data: {
          deployments_aggregate: { aggregate: { count: 120 } },
          contract_deployments_aggregate: { aggregate: { count: 7 } },
          other_deployments_aggregate: { aggregate: { count: 3 } },
          transfers_aggregate: { aggregate: { count: 8 } },
        },
        loading: false,
      };
    }
    return { data: { deployments, transfers: [] }, loading: false };
  });
  (useLazyQuery as jest.Mock).mockReturnValue([
    jest.fn(),
    {
      data: { deployments: [deployments[0]], contract_deployments: [], other_deployments: [], transfers: [] },
      loading: false,
    },
  ]);
  render(<MemoryRouter initialEntries={['/transactions?q=test']}><TransactionTrackerImproved /></MemoryRouter>);

  expect(screen.getByRole('tab', { name: 'All deploys (120)' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Contract deploys (7)' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Other deploys (3)' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'ASI transfers (8)' })).toBeInTheDocument();
  expect(await screen.findByText('Showing 1 of 120 matching deploys')).toBeInTheDocument();
});
