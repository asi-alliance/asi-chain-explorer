import React, { Profiler } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { print } from 'graphql';
import RealtimeActivityFeed from './RealtimeActivityFeed';
import { GET_LATEST_BLOCKS, GET_LATEST_DEPLOYMENTS, GET_LATEST_TRANSFERS } from '../graphql/queries';

jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: jest.fn() }));
// react-router-dom re-exports react-router/dom, which Jest cannot resolve here.
jest.mock('react-router-dom', () => {
  Object.assign(global, { TextEncoder: require('util').TextEncoder });
  return jest.requireActual('react-router');
});

function renderFeed(props: React.ComponentProps<typeof RealtimeActivityFeed> = {}) {
  return render(
    <MemoryRouter>
      <RealtimeActivityFeed {...props} />
    </MemoryRouter>
  );
}

test.each([
  ['loading', { data: undefined, loading: true }],
  ['failed', { data: undefined, loading: false, error: new Error('network error') }],
])('does not re-render in a loop while the activity queries are %s', async (_, result) => {
  (useQuery as jest.Mock).mockReturnValue(result);
  let renders = 0;
  render(
    <MemoryRouter>
      <Profiler id="feed" onRender={() => { renders += 1; }}>
        <RealtimeActivityFeed />
      </Profiler>
    </MemoryRouter>
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
  expect(renders).toBeLessThan(5);
});

test('shows activity skeletons while the feed loads', () => {
  (useQuery as jest.Mock).mockReturnValue({ data: undefined, loading: true });
  renderFeed({ compact: true });

  expect(screen.getByRole('status', { name: 'Loading live activity' })).toBeInTheDocument();
  // The shimmer rows are decorative, so they have no accessible role.
  // eslint-disable-next-line testing-library/no-node-access
  expect(document.querySelectorAll('.live-activity-skeleton__row')).toHaveLength(4);
});

test('groups DAG siblings at one height into a single activity row', async () => {
  const now = Date.now();
  const blocks = { blocks: [
    { block_number: '100', block_hash: 'aaaa1111bbbb2222', proposer: 'p1', timestamp: String(now), deployment_count: 1 },
    { block_number: '100', block_hash: 'cccc3333dddd4444', proposer: 'p2', timestamp: String(now - 1000), deployment_count: 2 },
  ] };
  const transfers = { transfers: [] };
  const deployments = { deployments: [] };
  (useQuery as jest.Mock).mockImplementation((query) => {
    if (query === GET_LATEST_BLOCKS) return { data: blocks };
    if (query === GET_LATEST_TRANSFERS) return { data: transfers };
    if (query === GET_LATEST_DEPLOYMENTS) return { data: deployments };
    return { data: undefined };
  });
  renderFeed({ compact: true });
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 50));
  });

  expect(screen.getAllByText('Height #100')).toHaveLength(1);
  expect(screen.getByText('2 sibling blocks · 3 deployments')).toBeInTheDocument();
  expect(screen.queryByText('Block #100')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Open height 100 with 2 sibling blocks' }))
    .toHaveAttribute('href', '/height/100?from=%2F');
});

test('links every activity row to its entity page', async () => {
  const now = Date.now();
  // Keep the query payloads stable: a fresh data object per render would
  // re-run the activity effect and loop, unlike Apollo's normalized cache.
  const blocks = { blocks: [
    { block_number: '101', block_hash: 'eeee5555ffff6666', proposer: 'p1', timestamp: String(now), deployment_count: 1 },
  ] };
  const transfers = { transfers: [
    {
      id: 7, deploy_id: 'deploy-transfer-7', amount_asi: '1.5',
      from_address: '1111from', to_address: '1111to', timestamp: String(now - 1000),
    },
  ] };
  const deployments = { deployments: [
    {
      deploy_id: 'deploy-contract-9', deployer: 'p2',
      deployment_type: 'smart_contract', timestamp: String(now - 2000),
    },
  ] };
  (useQuery as jest.Mock).mockImplementation((query) => {
    if (query === GET_LATEST_BLOCKS) return { data: blocks };
    if (query === GET_LATEST_TRANSFERS) return { data: transfers };
    if (query === GET_LATEST_DEPLOYMENTS) return { data: deployments };
    return { data: undefined };
  });

  renderFeed({ compact: true });
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 50));
  });

  expect(screen.getByRole('link', { name: 'Open block eeee5555ffff6666' }))
    .toHaveAttribute('href', '/block/hash/eeee5555ffff6666?from=%2F');
  expect(screen.getByRole('link', { name: 'Open transaction deploy-transfer-7' }))
    .toHaveAttribute('href', '/transaction/deploy-transfer-7?tab=transfers&from=%2F');
  expect(screen.getByRole('link', { name: 'Open deployment deploy-contract-9' }))
    .toHaveAttribute('href', '/transaction/deploy-contract-9?from=%2F');
});

test('does not repeat a transfer as a deployment', async () => {
  const now = Date.now();
  const deployId = 'deploy-transfer-7';
  const blocks = { blocks: [] };
  const transfers = { transfers: [
    {
      id: 7, deploy_id: deployId, amount_asi: '1.5',
      from_address: '1111from', to_address: '1111to', timestamp: String(now),
    },
  ] };
  const deployments = { deployments: [
    {
      deploy_id: deployId, deployer: 'p2', deployment_type: 'asi_transfer',
      timestamp: String(now), transfers: [{ id: 7 }],
    },
  ] };
  (useQuery as jest.Mock).mockImplementation((query) => {
    if (query === GET_LATEST_BLOCKS) return { data: blocks };
    if (query === GET_LATEST_TRANSFERS) return { data: transfers };
    if (query === GET_LATEST_DEPLOYMENTS) return { data: deployments };
    return { data: undefined };
  });

  renderFeed({ compact: true });
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 50));
  });

  expect(screen.getAllByText('Transfer: 1.5 ASI')).toHaveLength(1);
  expect(screen.queryByText('New Deployment')).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Open deployment/ })).not.toBeInTheDocument();
});

test.each([
  ['offline', { data: undefined, loading: false, error: new Error('down') }, 'Offline'],
  ['connecting', { data: undefined, loading: true }, 'Connecting'],
  ['live', { data: undefined, loading: false }, 'Live'],
])('reports the %s activity connection state', (_, result, label) => {
  (useQuery as jest.Mock).mockReturnValue(result);
  renderFeed();
  expect(screen.getByText(label)).toBeInTheDocument();
});

test('reports a degraded activity connection when cached data survives an error', () => {
  (useQuery as jest.Mock).mockReturnValue({
    data: {
      blocks: [{
        block_number: '1', block_hash: 'a'.repeat(64), proposer: 'p',
        timestamp: String(Date.now()), deployment_count: 0,
      }],
    },
    loading: false,
    error: new Error('down'),
  });
  renderFeed();
  expect(screen.getByText('Degraded')).toBeInTheDocument();
});
test('shows a retry action when every activity query fails', () => {
  const refetch = jest.fn();
  (useQuery as jest.Mock).mockReturnValue({
    data: undefined,
    loading: false,
    error: new Error('down'),
    refetch,
  });
  renderFeed({ compact: true });

  expect(screen.getByRole('alert')).toHaveTextContent('Activity is unavailable');
  expect(screen.queryByText('No recent activity')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry live activity' }));
  expect(refetch).toHaveBeenCalledTimes(3);
});

test('keeps cached rows and retries when some activity queries fail', async () => {
  const refetch = jest.fn();
  const blocks = { blocks: [{
    block_number: '1', block_hash: 'a'.repeat(64), proposer: 'p',
    timestamp: String(Date.now()), deployment_count: 0,
  }] };
  (useQuery as jest.Mock).mockImplementation((query) => (
    query === GET_LATEST_BLOCKS
      ? { data: blocks, loading: false, refetch }
      : { data: undefined, loading: false, error: new Error('down'), refetch }
  ));
  renderFeed({ compact: true });
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 50));
  });

  expect(screen.getByText('Block #1')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Some updates are unavailable.');
  fireEvent.click(screen.getByRole('button', { name: 'Retry live activity' }));
  expect(refetch).toHaveBeenCalledTimes(2);
});
test('requests up to ten rows from each activity stream', () => {
  (useQuery as jest.Mock).mockReturnValue({ data: undefined, loading: false });
  renderFeed({ compact: true });

  const limits = (useQuery as jest.Mock).mock.calls.slice(-3).map(([, options]) => options.variables.limit);
  expect(limits).toEqual([10, 10, 10]);
});

test('refreshes relative times without new activity data', () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-29T12:00:00Z'));
  try {
    const blocksData = { blocks: [{
      block_number: '1', block_hash: 'a'.repeat(64), proposer: 'p',
      timestamp: String(Date.now()), deployment_count: 0,
    }] };
    const emptyResult = { data: undefined, loading: false };
    (useQuery as jest.Mock).mockImplementation((query) => (
      query === GET_LATEST_BLOCKS
        ? { data: blocksData, loading: false }
        : emptyResult
    ));
    renderFeed({ compact: true });

    expect(screen.getByText('just now')).toBeInTheDocument();
    act(() => { jest.advanceTimersByTime(25_000); });
    expect(screen.getByText('a minute ago')).toBeInTheDocument();
  } finally {
    jest.useRealTimers();
  }
});

test('pauses polling while the tab is hidden and resumes when visible', () => {
  const visibility = jest.spyOn(document, 'visibilityState', 'get');
  try {
    visibility.mockReturnValue('visible');
    (useQuery as jest.Mock).mockReturnValue({ data: undefined, loading: false });
    renderFeed({ compact: true });
    const intervals = () => (useQuery as jest.Mock).mock.calls.slice(-3).map(([, options]) => options.pollInterval);
    expect(intervals()).toEqual([10_000, 10_000, 10_000]);

    visibility.mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(intervals()).toEqual([0, 0, 0]);

    visibility.mockReturnValue('visible');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(intervals()).toEqual([10_000, 10_000, 10_000]);
  } finally {
    visibility.mockRestore();
  }
});
test('filters transfer deployments before the activity limit', () => {
  expect(print(GET_LATEST_DEPLOYMENTS)).toMatch(/where:\s*\{_not:\s*\{transfers:\s*\{\}\}\}/);
});
test('buffers new rows while the activity list is scrolled', async () => {
  const now = Date.now();
  const first = { blocks: [{
    block_number: '1', block_hash: 'a'.repeat(64), proposer: 'p1', timestamp: String(now), deployment_count: 0,
  }] };
  const next = { blocks: [
    { block_number: '2', block_hash: 'b'.repeat(64), proposer: 'p2', timestamp: String(now + 1000), deployment_count: 0 },
    ...first.blocks,
  ] };
  let blocks = first;
  const empty = { transfers: [] };
  const noDeployments = { deployments: [] };
  (useQuery as jest.Mock).mockImplementation((query) => {
    if (query === GET_LATEST_BLOCKS) return { data: blocks, loading: false };
    if (query === GET_LATEST_TRANSFERS) return { data: empty, loading: false };
    if (query === GET_LATEST_DEPLOYMENTS) return { data: noDeployments, loading: false };
    return { data: undefined };
  });
  const view = render(
    <MemoryRouter>
      <RealtimeActivityFeed compact />
    </MemoryRouter>
  );
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
  expect(screen.getByText('Block #1')).toBeInTheDocument();

  const scroll = view.container.querySelector('.live-activity__scroll') as HTMLElement;
  scroll.scrollTop = 100;
  blocks = next;
  view.rerender(<MemoryRouter><RealtimeActivityFeed compact /></MemoryRouter>);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });

  expect(screen.queryByText('Block #2')).not.toBeInTheDocument();
  const newButton = screen.getByRole('button', { name: 'Show 1 new activities' });
  fireEvent.click(newButton);
  expect(screen.getByText('Block #2')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /new activities/ })).not.toBeInTheDocument();
});
