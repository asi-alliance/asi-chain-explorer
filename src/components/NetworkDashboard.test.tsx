import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import NetworkDashboard, { formatMetric, formatWindow } from './NetworkDashboard';
import { useIndexerStatus } from '../hooks/useIndexerStatus';

jest.mock('@apollo/client', () => ({
  ...jest.requireActual('@apollo/client'),
  useQuery: jest.fn(),
}));

jest.mock('../hooks/useIndexerStatus', () => ({
  INDEXER_STATUS_POLL_MS: 15_000,
  useIndexerStatus: jest.fn(),
}));

jest.mock('react-router-dom', () => {
  Object.assign(global, { TextEncoder: require('util').TextEncoder });
  // CRA's Jest resolver predates react-router-dom's react-router/dom export.
  return jest.requireActual('react-router');
});

jest.mock('recharts', () => {
  const React = require('react');
  const Passthrough = ({ children }: any) => React.createElement('div', null, children);
  return {
    ResponsiveContainer: Passthrough,
    ComposedChart: Passthrough,
    AreaChart: Passthrough,
    Area: () => null,
    Line: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Legend: () => null,
  };
});

jest.mock('framer-motion', () => {
  const React = require('react');
  const MotionDiv = ({ children, initial, animate, transition, ...rest }: any) =>
    React.createElement('div', rest, children);
  return { motion: new Proxy({}, { get: () => MotionDiv }) };
});

const bucket = (overrides: Record<string, string> = {}) => ({
  bucket_start: '2026-11-26T10:00:00Z',
  bucket_end: new Date().toISOString(),
  avg_block_time_seconds: '3.5',
  avg_tps: '0.00194444444444444444',
  deployments_count: '74',
  transfers_count: '2',
  ...overrides,
});

const peak = (overrides: Record<string, any> = {}) => ({
  peak_tps: '2',
  window_start: '2026-11-26T11:00:01Z',
  window_end: '2026-11-26T11:00:02Z',
  deployments_count: '2',
  window_seconds: 1,
  ...overrides,
});

const statsData = (overrides: Record<string, any> = {}) => ({
  get_network_metrics: [bucket()],
  get_peak_tps: [peak()],
  network_stats: [
    {
      total_validators: 3,
      active_validators: 3,
      validators_in_quarantine: 0,
      consensus_participation: '100.00',
      consensus_status: 'healthy',
      block_number: '10269',
    },
  ],
  blocks: [{ block_number: '10275', block_hash: 'abc' }],
  ...overrides,
});

const queryResult = (result: Record<string, any>) => ({
  refetch: jest.fn(),
  ...result,
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <NetworkDashboard />
    </MemoryRouter>
  );

afterEach(() => {
  jest.clearAllMocks();
});

beforeEach(() => {
  (useIndexerStatus as jest.Mock).mockReturnValue({
    data: {
      lastIndexedBlock: 10274,
      latestBlock: 10275,
      lastUpdate: new Date(),
      lag: 1,
      percentage: 99.99,
      label: 'Syncing',
    },
    loading: false,
    error: false,
  });
});

test('shows consensus health and links the latest height', () => {
  (useQuery as jest.Mock).mockReturnValue(
    queryResult({ data: statsData(), loading: false })
  );
  renderPage();

  expect(screen.getByText('Consensus')).toBeInTheDocument();
  expect(screen.getByText('Healthy')).toBeInTheDocument();
  expect(screen.getByText('100.00% participation')).toBeInTheDocument();
  expect(screen.getByText('3 / 3')).toBeInTheDocument();
  expect(screen.getByText('No validators in quarantine')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '10,275' })).toHaveAttribute(
    'href',
    '/height/10275?from=%2F'
  );
  expect(screen.getByRole('link', { name: '3 / 3' })).toHaveAttribute(
    'href',
    '/validators?from=%2F'
  );
});

test('shows all deployments in the selected range, including transfers', () => {
  (useQuery as jest.Mock).mockReturnValue(
    queryResult({
      data: statsData({
        get_network_metrics: [
          bucket({ deployments_count: '74', transfers_count: '2' }),
          bucket({
            bucket_start: '2026-11-26T11:00:00Z',
            deployments_count: '26',
            transfers_count: '1',
          }),
        ],
      }),
      loading: false,
    })
  );
  renderPage();

  expect(screen.getByText('Transactions (1d)')).toBeInTheDocument();
  expect(screen.getByText('100')).toBeInTheDocument();
  expect(screen.getByText('All deployments · 3 transfers · 0.0012 TPS')).toBeInTheDocument();
  expect(screen.getByText('3.5s')).toBeInTheDocument();
});

test('formats rates below four-decimal precision with an honest bound', () => {
  expect(formatMetric(0.00001)).toBe('< 0.0001');
});

test('formats chart bucket and peak windows', () => {
  expect(formatWindow(1)).toBe('1s');
  expect(formatWindow(600)).toBe('10m');
  expect(formatWindow(3600)).toBe('1h');
  expect(formatWindow(10800)).toBe('3h');
  expect(formatWindow(86400)).toBe('1d');
  expect(formatWindow(259200)).toBe('3d');
  expect(formatWindow(0)).toBe('—');
});

test('requests a one-second peak window for the selected range', () => {
  const variables: any[] = [];
  (useQuery as jest.Mock).mockImplementation((query, options) => {
    if (query.definitions?.[0]?.name?.value === 'GetPeakTps') variables.push(options.variables);
    return queryResult({ data: statsData(), loading: false });
  });
  renderPage();

  expect(variables).toContainEqual({ hours: 24, windowSeconds: 1 });
  fireEvent.click(screen.getByRole('button', { name: '30d' }));
  expect(variables).toContainEqual({ hours: 720, windowSeconds: 1 });
});

test('keeps the dashboard usable when the indexer has no peak resolver', () => {
  (useQuery as jest.Mock).mockImplementation((query) => {
    if (query.definitions?.[0]?.name?.value === 'GetPeakTps') {
      return queryResult({ data: undefined, loading: false, error: new Error('unknown field') });
    }
    return queryResult({ data: statsData(), loading: false });
  });
  renderPage();

  expect(screen.getByText('Peak metric unavailable; retrying')).toBeInTheDocument();
  expect(screen.getByText('AVG TPS')).toBeInTheDocument();
});

test('requests the 30-day range', () => {
  const variables: any[] = [];
  (useQuery as jest.Mock).mockImplementation((query, options) => {
    if (query.definitions?.[0]?.name?.value === 'GetStats') variables.push(options.variables);
    return queryResult({ data: statsData(), loading: false });
  });
  renderPage();

  fireEvent.click(screen.getByRole('button', { name: '30d' }));

  expect(variables).toContainEqual({ hours: 720, divisions: 10 });
});

test('shows average and peak TPS', () => {
  const now = Date.now();
  (useQuery as jest.Mock).mockReturnValue(
    queryResult({
      data: statsData({
        get_network_metrics: [
          bucket({ avg_tps: '0.001', bucket_end: new Date(now - 60_000).toISOString() }),
          bucket({
            bucket_start: '2026-11-26T11:00:00Z',
            avg_tps: '0.004',
            bucket_end: new Date(now - 20_000).toISOString(),
          }),
        ],
        get_peak_tps: [
          peak({
            peak_tps: '2',
            window_start: new Date(now - 30_000).toISOString(),
            window_end: new Date(now - 29_000).toISOString(),
            deployments_count: '2',
          }),
        ],
      }),
      loading: false,
    })
  );
  renderPage();

  expect(screen.getByText('AVG TPS')).toBeInTheDocument();
  expect(screen.getByText('Peak TPS')).toBeInTheDocument();
  expect(screen.getByText('0.004')).toBeInTheDocument();
  expect(screen.getByText('2')).toBeInTheDocument();
  expect(screen.getByText(/1s window/)).toBeInTheDocument();
  expect(screen.getByText(/3h average/)).toBeInTheDocument();
  expect(screen.queryByText(/Metrics through/)).not.toBeInTheDocument();
  expect(screen.queryByText(/pre-aggregation is stale/)).not.toBeInTheDocument();
});

test('shows a stale metrics warning', () => {
  const stale = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  (useQuery as jest.Mock).mockReturnValue(
    queryResult({
      data: statsData({ get_network_metrics: [bucket({ bucket_end: stale })] }),
      loading: false,
    })
  );
  renderPage();

  expect(screen.getByText('Metrics are stale')).toBeInTheDocument();
});

test('shows skeletons while the first response loads', () => {
  (useQuery as jest.Mock).mockReturnValue(
    queryResult({ data: undefined, loading: true })
  );
  const { container } = renderPage();

  expect(container.querySelectorAll('.skeleton--stat')).toHaveLength(7);
  expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
});

test('offers a retry when statistics are unavailable', () => {
  const refetch = jest.fn();
  (useQuery as jest.Mock).mockReturnValue(
    queryResult({ data: undefined, loading: false, error: new Error('boom'), refetch })
  );
  renderPage();

  expect(screen.getByText('Statistics are unavailable.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
  expect(refetch).toHaveBeenCalled();
});

test('marks a range without activity instead of drawing an empty chart', () => {
  (useQuery as jest.Mock).mockReturnValue(
    queryResult({
      data: statsData({
        get_network_metrics: [
          bucket({
            deployments_count: '0',
            transfers_count: '0',
          }),
        ],
      }),
      loading: false,
    })
  );
  renderPage();

  expect(screen.getByText('No activity in this range')).toBeInTheDocument();
});

test('keeps a height above 2^53 exact in the card and its link', () => {
  (useQuery as jest.Mock).mockReturnValue(
    queryResult({
      data: statsData({
        blocks: [{ block_number: '9007199254740993', block_hash: 'abc' }],
      }),
      loading: false,
    })
  );
  renderPage();

  expect(screen.getByRole('link', { name: '9,007,199,254,740,993' })).toHaveAttribute(
    'href',
    '/height/9007199254740993?from=%2F'
  );
});

test('shows the indexer status, sync progress and last indexed block', () => {
  const lastUpdate = new Date();
  (useQuery as jest.Mock).mockReturnValue(
    queryResult({
      data: statsData({
        blocks: [{ block_number: '10451', block_hash: 'abc' }],
      }),
      loading: false,
    })
  );
  (useIndexerStatus as jest.Mock).mockReturnValue({
    data: {
      lastIndexedBlock: 10450,
      latestBlock: 10450,
      lastUpdate,
      lag: 0,
      percentage: 100,
      label: 'Synced',
    },
    loading: false,
    error: false,
  });
  renderPage();

  expect(screen.getByText('Indexer Status')).toBeInTheDocument();
  expect(screen.getByText('Synced')).toBeInTheDocument();
  expect(screen.getByText('100.00%')).toBeInTheDocument();
  expect(screen.getByText('0 blocks behind node #10,450')).toBeInTheDocument();
  expect(screen.getByText('Checked every 15 seconds')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '10,450' })).toHaveAttribute(
    'href',
    '/height/10450?from=%2F'
  );
  expect(screen.getByRole('progressbar', { name: 'Sync Progress progress' })).toHaveAttribute(
    'aria-valuenow',
    '100'
  );
  expect(screen.getByText(/^Last indexed /)).toHaveAttribute(
    'title',
    expect.stringMatching(/\d{4}/)
  );
});

test('keeps a nearly synced indexer below 100 percent', () => {
  (useQuery as jest.Mock).mockReturnValue(
    queryResult({ data: statsData(), loading: false })
  );
  (useIndexerStatus as jest.Mock).mockReturnValue({
    data: {
      lastIndexedBlock: 10274,
      latestBlock: 10275,
      lastUpdate: new Date(),
      lag: 1,
      percentage: 99.9999,
      label: 'Syncing',
    },
    loading: false,
    error: false,
  });
  renderPage();

  expect(screen.getByText('99.99%')).toBeInTheDocument();
  expect(screen.getByText('1 block behind node #10,275')).toBeInTheDocument();
});

test('reports indexer failure and an ahead cursor without a progress bar', () => {
  (useQuery as jest.Mock).mockReturnValue(
    queryResult({ data: statsData(), loading: false })
  );
  (useIndexerStatus as jest.Mock).mockReturnValue({
    data: null,
    loading: false,
    error: true,
  });
  const { unmount } = renderPage();

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Indexer status is unavailable. Retrying automatically.'
  );
  expect(screen.getByText('Unavailable')).toBeInTheDocument();
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();

  unmount();
  (useIndexerStatus as jest.Mock).mockReturnValue({
    data: {
      lastIndexedBlock: 120,
      latestBlock: 100,
      lastUpdate: new Date(),
      lag: -20,
      percentage: null,
      label: 'Ahead of node',
    },
    loading: false,
    error: false,
  });
  renderPage();

  expect(screen.getByText('20 blocks ahead of node #100')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent(
    'The indexer is ahead of the node.'
  );
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
});
test('marks indexer status as paused in a hidden tab', () => {
  (useQuery as jest.Mock).mockReturnValue(queryResult({ data: statsData(), loading: false }));
  const visibility = jest.spyOn(document, 'visibilityState', 'get');
  try {
    renderPage();
    expect(screen.getByText('Checked every 15 seconds')).toBeInTheDocument();

    visibility.mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(screen.getByText('Updates paused')).toBeInTheDocument();
  } finally {
    visibility.mockRestore();
  }
});

test('slows polling for large ranges and pauses it in a hidden tab', () => {
  const statsIntervals: number[] = [];
  const peakIntervals: number[] = [];
  (useQuery as jest.Mock).mockImplementation((query, options) => {
    const name = query.definitions?.[0]?.name?.value;
    (name === 'GetPeakTps' ? peakIntervals : statsIntervals).push(options.pollInterval);
    return queryResult({ data: statsData(), loading: false });
  });
  renderPage();
  expect(statsIntervals.at(-1)).toBe(10_000);
  expect(peakIntervals.at(-1)).toBe(30_000);

  fireEvent.click(screen.getByRole('button', { name: '30d' }));
  expect(statsIntervals.at(-1)).toBe(60_000);
  expect(peakIntervals.at(-1)).toBe(60_000);

  const visibility = jest.spyOn(document, 'visibilityState', 'get');
  try {
    visibility.mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(statsIntervals.at(-1)).toBe(0);
    expect(peakIntervals.at(-1)).toBe(0);

    visibility.mockReturnValue('visible');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(statsIntervals.at(-1)).toBe(60_000);
    expect(peakIntervals.at(-1)).toBe(60_000);
  } finally {
    visibility.mockRestore();
  }
});
test('marks a metrics range as partial when coverage starts late', () => {
  const now = Date.now();
  const start = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
  const active = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  (useQuery as jest.Mock).mockReturnValue(queryResult({
    data: statsData({
      get_network_metrics: [
        bucket({ bucket_start: start, bucket_end: active, deployments_count: '0', transfers_count: '0', avg_tps: '0' }),
        bucket({ bucket_start: active, bucket_end: new Date(now).toISOString() }),
      ],
    }),
    loading: false,
  }));
  renderPage();
  fireEvent.click(screen.getByRole('button', { name: '30d' }));

  expect(screen.getByText('Transactions (30d, partial)')).toBeInTheDocument();
  expect(screen.queryByText(/Metrics start/)).not.toBeInTheDocument();
});
