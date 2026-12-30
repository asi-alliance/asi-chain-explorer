import React from 'react';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import ValidatorsPage from './ValidatorsPage';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn() }));
jest.mock('react-router-dom', () => {
  Object.assign(global, { TextEncoder: require('util').TextEncoder });
  // CRA's Jest resolver predates react-router-dom's react-router/dom export.
  return jest.requireActual('react-router');
});

const KEY = '04' + 'ab'.repeat(40);

function renderValidators(data: any) {
  cleanup();
  (useQuery as jest.Mock).mockReturnValue({
    data,
    loading: false,
    error: undefined,
    refetch: jest.fn(),
  });
  render(<MemoryRouter><ValidatorsPage /></MemoryRouter>);
  const rows = screen.getAllByRole('row').slice(1);
  return rows.map(row => within(row).getAllByRole('cell').map(cell => cell.textContent));
}

const validator = (overrides: object = {}) => ({
  public_key: KEY, status: 'active', total_stake: '0', token_decimals: 18,
  first_seen_block: '0', last_seen_block: '100', created_at: '', ...overrides,
});
const bond = (block_number: unknown, stake: string, token_decimals = 18) =>
  ({ validator_public_key: KEY, block_number, stake, token_decimals });

test.each([
  ['100', '99'],
  ['10', '9'],
])('selects the bond at string height %s over %s (issue #61)', (newer, older) => {
  // Hasura already returns bonds in block_number desc order.
  const [row] = renderValidators({
    validators: [validator()],
    validator_bonds: [bond(newer, '1000000000000000000'), bond(older, '2000000000000000000')],
    blocks: [],
  });
  expect(row[1]).toBe('1');
  expect(row[6]).toBe(`#${newer}`);
});

test('polls validators slowly and pauses in a hidden tab', () => {
  cleanup();
  (useQuery as jest.Mock).mockReturnValue({
    data: { validators: [], validator_bonds: [], blocks: [] },
    loading: false,
    error: undefined,
    refetch: jest.fn(),
  });
  render(<MemoryRouter><ValidatorsPage /></MemoryRouter>);
  const interval = (name: string) => {
    const calls = (useQuery as jest.Mock).mock.calls;
    for (let index = calls.length - 1; index >= 0; index -= 1) {
      const operation = calls[index][0].definitions?.find(
        (definition: any) => definition.kind === 'OperationDefinition'
      );
      if (operation?.name?.value === name) {
        return calls[index][1]?.pollInterval;
      }
    }
    return undefined;
  };

  expect(interval('GetActiveValidators')).toBe(60_000);
  expect(interval('GetRecentProposers')).toBe(200_000);

  const visibility = jest.spyOn(document, 'visibilityState', 'get');
  try {
    visibility.mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(interval('GetActiveValidators')).toBe(0);
    expect(interval('GetRecentProposers')).toBe(0);
  } finally {
    visibility.mockRestore();
  }
});

test('selects the numerically newest bond regardless of response order and legacy number heights', () => {
  const [row] = renderValidators({
    validators: [validator()],
    validator_bonds: [bond('99', '2'), bond(100, '1'), bond('9', '3')],
    blocks: [],
  });
  expect(row[6]).toBe('#100');
  expect(row[1]).toBe('0.000000000000000001');
});

test('keeps exact heights beyond 2^53 and valid genesis height zero', () => {
  const [row] = renderValidators({
    validators: [validator()],
    validator_bonds: [bond('9007199254740992', '6'), bond('9007199254740993', '5'), bond('0', '7')],
    blocks: [],
  });
  expect(row[6]).toBe('#9007199254740993');
  expect(row[1]).toBe('0.000000000000000005');

  const [genesis] = renderValidators({
    validators: [validator()],
    validator_bonds: [bond('0', '100000000', 8)],
    blocks: [],
  });
  expect(genesis[6]).toBe('#0');
  expect(genesis[1]).toBe('1');
});

test('does not let malformed or unsafe heights replace a valid bond', () => {
  const [row] = renderValidators({
    validators: [validator()],
    validator_bonds: [bond('1e9', '9'), bond(Number.MAX_SAFE_INTEGER + 2, '9'), bond('100', '1000000000000000000'),
      bond(' 200', '9'), bond('-1', '9')],
    blocks: [],
  });
  expect(row[6]).toBe('#100');
  expect(row[1]).toBe('1');
});

test("keeps each bond's recorded 8/18 decimals in stake, total and percentages", () => {
  const other = '04' + 'cd'.repeat(40);
  const rows = renderValidators({
    validators: [validator(), validator({ public_key: other })],
    validator_bonds: [
      bond('100', '1000000000000000001'),
      { validator_public_key: other, block_number: '50', stake: '100000000', token_decimals: 8 },
    ],
    blocks: [],
  });
  expect(rows.map(row => row[1])).toEqual(['1.000000000000000001', '1']);
  expect(screen.getByText(/^2\.000000000000000001 ASI$/)).toBeInTheDocument();
  expect(rows.map(row => row[2])).toEqual(['50%', '49.99%']);
});

test('prefers the duplicate validator record with the numerically newer last_seen_block', () => {
  const abbreviated = `${KEY.slice(0, 8)}...${KEY.slice(-8)}`;
  const [row] = renderValidators({
    validators: [
      validator({ public_key: abbreviated, last_seen_block: '100' }),
      validator({ public_key: abbreviated, last_seen_block: '99' }),
      validator({ public_key: abbreviated, last_seen_block: '9' }),
    ],
    validator_bonds: [],
    blocks: [],
  });
  expect(screen.getAllByRole('row')).toHaveLength(2);
  expect(row[5]).toBe('#100');
});

test('keeps inactive and bonded validators out of the active count, total, average and percentages (issue #66)', () => {
  const bonded = '04' + 'cd'.repeat(40);
  const inactive = '04' + 'ef'.repeat(40);
  cleanup();
  (useQuery as jest.Mock).mockReturnValue({
    data: {
      validators: [
        validator({ total_stake: '1000000000000000000' }),
        validator({ public_key: bonded, status: 'bonded', total_stake: '3000000000000000000' }),
        validator({ public_key: inactive, status: 'inactive', total_stake: '50000000000000000000' }),
      ],
      validator_bonds: [],
      blocks: [],
    },
    loading: false,
    error: undefined,
    refetch: jest.fn(),
  });
  render(<MemoryRouter><ValidatorsPage /></MemoryRouter>);

  const cells = (table: HTMLElement) => within(table).getAllByRole('row').slice(1)
    .map(row => within(row).getAllByRole('cell').map(cell => cell.textContent));
  const cardValue = (label: string) =>
    screen.getByText(label).closest('section')?.querySelector('.summary-card__value');

  const active = cells(screen.getByRole('table', { name: 'Active Validators' }));
  expect(active).toHaveLength(1);
  expect(active[0][1]).toBe('1');
  expect(active[0][2]).toBe('100%');
  const activeHeading = screen.getByRole('heading', { name: 'Active Validators' });
  expect(activeHeading.closest('.summary-grid')).toBeNull();
  expect(document.querySelectorAll('.summary-grid .summary-card__value')).toHaveLength(2);
  expect(cardValue('Active ASI Staked')).toHaveTextContent('1 ASI');
  expect(cardValue('Avg. Active Stake')).toHaveTextContent('1 ASI');

  const bondedRows = cells(screen.getByRole('table', { name: 'Bonded, Not Active' }));
  expect(bondedRows).toHaveLength(1);
  expect(bondedRows[0][1]).toBe('3');
  expect(bondedRows[0][5]).toBe('Bonded');

  const inactiveRows = cells(screen.getByRole('table', { name: 'Inactive Validators' }));
  expect(inactiveRows).toHaveLength(1);
  expect(inactiveRows[0][1]).toBe('50');
  expect(inactiveRows[0][5]).toBe('Inactive');
});

test('separates active-set validators with no proposed blocks from active and inactive lists', () => {
  const offline = '04' + 'cd'.repeat(40);
  const inactive = '04' + 'ef'.repeat(40);
  const blocks = Array.from({ length: 120 }, (_, index) => ({
    block_hash: `hash-${index}`,
    block_number: String(120 - index),
    proposer: KEY,
  }));
  cleanup();
  (useQuery as jest.Mock).mockReturnValue({
    data: {
      validators: [
        validator({ total_stake: '1000000000000000000', first_seen_block: '0' }),
        validator({ public_key: offline, total_stake: '2000000000000000000', first_seen_block: '1' }),
        validator({ public_key: inactive, status: 'inactive', total_stake: '3000000000000000000' }),
      ],
      validator_bonds: [],
      blocks,
      network_stats: [{
        consensus_status: 'healthy',
        consensus_participation: '100.00',
        validators_in_quarantine: 0,
        block_number: '120',
      }],
    },
    loading: false,
    error: undefined,
    refetch: jest.fn(),
  });
  render(<MemoryRouter><ValidatorsPage /></MemoryRouter>);

  const cells = (table: HTMLElement) => within(table).getAllByRole('row').slice(1)
    .map(row => within(row).getAllByRole('cell').map(cell => cell.textContent));

  const active = cells(screen.getByRole('table', { name: 'Active Validators' }));
  expect(active).toHaveLength(1);
  expect(active[0][1]).toBe('1');
  expect(active[0][2]).toBe('100%');

  const notProposing = cells(screen.getByRole('table', { name: 'Not Proposing' }));
  expect(notProposing).toHaveLength(1);
  expect(notProposing[0][1]).toBe('2');
  expect(notProposing[0][2]).toBe('0 (0.0%)');
  expect(notProposing[0][5]).toBe('Not proposing');

  const inactiveRows = cells(screen.getByRole('table', { name: 'Inactive Validators' }));
  expect(inactiveRows).toHaveLength(1);
  expect(inactiveRows[0][5]).toBe('Inactive');
  expect(screen.getByText('1 not proposing')).toBeInTheDocument();
});

test('does not call a validator not proposing before it has been eligible for the window', () => {
  const newcomer = '04' + 'cd'.repeat(40);
  const blocks = Array.from({ length: 120 }, (_, index) => ({
    block_hash: `hash-${index}`,
    block_number: String(120 - index),
    proposer: KEY,
  }));
  cleanup();
  (useQuery as jest.Mock).mockReturnValue({
    data: {
      validators: [
        validator({ public_key: newcomer, total_stake: '1000000000000000000', first_seen_block: '120' }),
      ],
      validator_bonds: [],
      blocks,
    },
    loading: false,
    error: undefined,
    refetch: jest.fn(),
  });
  render(<MemoryRouter><ValidatorsPage /></MemoryRouter>);

  const active = within(screen.getByRole('table', { name: 'Active Validators' }))
    .getAllByRole('row').slice(1);
  expect(active).toHaveLength(1);
  expect(screen.queryByRole('table', { name: 'Not Proposing' })).not.toBeInTheDocument();
});

test('shows no active validators when every validator is inactive', () => {
  cleanup();
  (useQuery as jest.Mock).mockReturnValue({
    data: { validators: [validator({ status: 'inactive', total_stake: '1000000000000000000' })], validator_bonds: [], blocks: [] },
    loading: false,
    error: undefined,
    refetch: jest.fn(),
  });
  render(<MemoryRouter><ValidatorsPage /></MemoryRouter>);

  expect(screen.queryByRole('table', { name: 'Active Validators' })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Active Validators' })).toBeInTheDocument();
  expect(screen.getByText('No validators are in the current active set')).toBeInTheDocument();
  expect(screen.getByText(/^0 ASI$/)).toBeInTheDocument();
  expect(screen.getByText(/^0\.00 ASI$/)).toBeInTheDocument();
  expect(screen.getByRole('table', { name: 'Inactive Validators' })).toBeInTheDocument();
});

test('reports a failed validator query instead of zero stake', () => {
  cleanup();
  (useQuery as jest.Mock).mockReturnValue({
    data: undefined,
    loading: false,
    error: new Error('database timeout'),
    refetch: jest.fn(),
  });
  render(<MemoryRouter><ValidatorsPage /></MemoryRouter>);

  const alert = screen.getByRole('alert');
  expect(alert).toHaveTextContent('Validator data is unavailable: database timeout');
  expect(within(alert).getByRole('button', { name: /Retry/ })).toBeInTheDocument();
  expect(screen.queryByText(/ASI Staked/)).not.toBeInTheDocument();
});

test('shows consensus health and the snapshot height', () => {
  renderValidators({
    validators: [validator()],
    validator_bonds: [],
    blocks: [],
    network_stats: [{
      consensus_status: 'healthy',
      consensus_participation: '100.00',
      validators_in_quarantine: 0,
      block_number: '10319',
    }],
  });

  const strip = screen.getByRole('status');
  expect(strip).toHaveTextContent('Consensus: Healthy');
  expect(strip).toHaveTextContent('100.00% participation');
  expect(strip).toHaveTextContent('0 in quarantine');
  expect(strip).toHaveTextContent('as of #10,319');
});

test('labels proposed blocks with their window and share', () => {
  renderValidators({
    validators: [validator()],
    validator_bonds: [],
    blocks: [
      { block_hash: 'a', block_number: '1', proposer: KEY },
      { block_hash: 'b', block_number: '2', proposer: KEY },
      { block_hash: 'c', block_number: '3', proposer: 'other' },
      { block_hash: 'd', block_number: '4', proposer: 'other' },
    ],
  });

  expect(screen.getByRole('columnheader', { name: 'Proposed (last 1,000)' })).toBeInTheDocument();
  expect(screen.getAllByText('(50.0%)').length).toBeGreaterThan(0);
});

test('offers a copy action for the full validator key', () => {
  renderValidators({ validators: [validator()], validator_bonds: [], blocks: [] });

  expect(screen.getByRole('button', {
    name: `Copy validator public key ${KEY}`,
  })).toBeInTheDocument();
});
