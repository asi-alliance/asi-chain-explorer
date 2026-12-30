import React from 'react';
import { ApolloClient, ApolloLink, ApolloProvider, InMemoryCache, Observable } from '@apollo/client';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SearchResultsPage from './SearchResultsPage';
import { FromNavProvider } from '../components/FromNav';
import { defaultOptions } from '../apolloDefaults';

jest.mock('react-router-dom', () => {
  Object.assign(global, { TextEncoder: require('util').TextEncoder });
  // CRA's Jest resolver predates react-router-dom's react-router/dom export.
  return jest.requireActual('react-router');
});

const blocks = Array.from({ length: 5025 }, (_, i) => ({
  block_hash: `hash${String(i).padStart(6, '0')}`, block_number: String(i),
  timestamp: String(1700000000000 + i), proposer: 'validator',
}));

function renderSearch(search: string, link: ApolloLink) {
  const client = new ApolloClient({ cache: new InMemoryCache(), link });
  return render(<ApolloProvider client={client}><MemoryRouter initialEntries={[`/search?${search}`]}>
    <FromNavProvider>
      <SearchResultsPage />
    </FromNavProvider>
  </MemoryRouter></ApolloProvider>);
}

function fixture(search: string) {
  const requests: Array<{ limit: number; offset: number }> = [];
  renderSearch(search, new ApolloLink(operation => {
    const field = (operation.query.definitions[0] as any).selectionSet.selections
      .find((selection: any) => selection.name.value === 'blocks');
    const offsetArgument = field.arguments.find((argument: any) => argument.name.value === 'offset');
    const offset = offsetArgument ? operation.variables[offsetArgument.value.name.value] : 0;
    const { limit, order } = operation.variables;
    requests.push({ limit, offset });
    const sorted = order === 'asc' ? blocks : [...blocks].reverse();
    return Observable.of({ data: { blocks: sorted.slice(offset, offset + Math.min(limit, 5000)),
      transfers: [], deployments: [] } });
  }));
  return requests;
}

test('continues beyond the public 5000-row cap and supports previous-page navigation', async () => {
  const requests = fixture('q=hash&type=blocks&order=asc&page=250');
  await screen.findByRole('link', { name: 'Block #4980' });
  expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('link', { name: 'Block #5000' });
  expect(screen.getAllByRole('link')).toHaveLength(20);
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('link', { name: 'Block #5020' });
  expect(screen.getAllByRole('link')).toHaveLength(5);
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
  await screen.findByRole('link', { name: 'Block #5000' });
  expect(requests.every(request => request.limit <= 200)).toBe(true);
  expect(requests.some(request => request.offset === 5000)).toBe(true);
}, 15000);

test('submitting a wallet address searches deployments when that type is selected', async () => {
  const address = '1111x5QCpTeTXakyVzda9zAVyo6vnSG2WTd9TJ3n93LmMYRhzZouR';
  const deployment = { deploy_id: 'matching-deploy', deployer_address: address, deployer: 'key',
    block_hash: 'hash', block_number: '7', timestamp: '1700000000000', errored: false, deployment_type: 'deploy' };
  renderSearch('', new ApolloLink(({ variables }) => {
    expect(variables.blocks).toEqual({ _or: [] });
    expect(variables.transfers).toEqual({ _or: [] });
    expect(variables.deployments._or).toContainEqual({ deployer_address: { _like: `%${address}%` } });
    return Observable.of({ data: { blocks: [], transfers: [], deployments: [deployment] } });
  }));
  fireEvent.click(screen.getByRole('tab', { name: 'Transactions' }));
  fireEvent.change(screen.getByLabelText('Block height or hash, transaction ID, or address'), { target: { value: address } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  const result = await screen.findByRole('link', { name: 'Transaction matching-deploy' });
  expect(result.getAttribute('href')).toMatch(/^\/transaction\/matching-deploy\?from=/);
  expect(screen.getByRole('tab', { name: 'Transactions' })).toHaveAttribute('aria-selected', 'true');
});

test('shows an unindexed deploy from the pending buffer', async () => {
  const sig = 'a'.repeat(128);
  renderSearch(`q=${sig}`, new ApolloLink((operation) => {
    if (operation.operationName === 'GetPendingDeploy') {
      return Observable.of({ data: { pending_deploys: [{
        sig, is_rejected: false, timestamp: String(Date.now()), included_deployment: null,
      }] } });
    }
    return Observable.of({ data: { blocks: [], transfers: [], deployments: [] } });
  }));

  const link = await screen.findByRole('link', { name: /Pending deploy/ });
  expect(link).toHaveAttribute('href', `/transaction/${sig}?from=${encodeURIComponent(`/search?q=${sig}`)}`);
  expect(screen.getByText(/Waiting in the validator buffer/)).toBeInTheDocument();
});

test('opens a deep-linked page beyond the public row cap', async () => {
  fixture('q=hash&type=blocks&order=desc&page=251');
  await screen.findByRole('link', { name: 'Block #24' });
  expect(screen.getAllByRole('link')).toHaveLength(20);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled());
});

test('mixed pages reuse cursors for Next/Previous and return to page one when options change', async () => {
  const requests: any[] = [];
  const data: Record<string, any[]> = {
    blocks: blocks.slice(0, 45), deployments: [],
    transfers: [0, 1].map(i => ({ id: String(i + 1), deploy_id: `transfer${i}`,
      timestamp: blocks[i].timestamp, from_address: 'a', to_address: 'b',
      status: 'success', amount_asi: '1' })),
  };
  function matches(row: any, filter: any): boolean {
    if (filter._and) return filter._and.every((part: any) => matches(row, part));
    if (filter._or) return filter._or.some((part: any) => matches(row, part));
    return Object.entries(filter).every(([field, operators]) =>
      Object.entries(operators as object).every(([operator, expected]) => {
        // The fixture matches either search term; evaluate the actual continuation filters.
        if (operator === '_ilike') return true;
        const value = field === 'timestamp' ? BigInt(row[field]) : row[field];
        const boundary = field === 'timestamp' ? BigInt(expected as string) : expected;
        return operator === '_eq' ? value === boundary : operator === '_gt' ? value > boundary : value < boundary;
      }));
  }
  renderSearch('q=hash&type=all&order=asc&page=2', new ApolloLink(operation => {
    const variables = operation.variables;
    requests.push(variables);
    return Observable.of({ data: Object.fromEntries(Object.entries(data).map(([stream, rows]) => {
      const sorted = variables.order === 'asc' ? rows : [...rows].reverse();
      return [stream, sorted.filter(row => matches(row, variables[stream]))
        .slice(variables.offset, variables.offset + variables.limit)];
    })) });
  }));
  await screen.findByRole('link', { name: 'Block #18' });
  requests.length = 0;
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('link', { name: 'Block #38' });
  expect(requests).toHaveLength(3);
  for (const [index, stream] of ['blocks', 'transfers', 'deployments'].entries()) {
    expect(requests[index]).toMatchObject({ offset: 0, limit: 200 });
    expect(requests[index][stream]._and).toHaveLength(2);
  }
  requests.length = 0;
  fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
  await screen.findByRole('link', { name: 'Block #18' });
  expect(requests).toHaveLength(3);
  expect(requests[0].blocks._and).toHaveLength(2);

  requests.length = 0;
  fireEvent.change(screen.getByLabelText('Result order'), { target: { value: 'desc' } });
  await screen.findByRole('link', { name: 'Block #44' });
  expect(requests).toHaveLength(3);
  expect(requests[0].blocks._and).toBeUndefined();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('link', { name: 'Block #24' });
  requests.length = 0;
  const input = screen.getByLabelText('Block height or hash, transaction ID, or address');
  fireEvent.change(input, { target: { value: 'new' } });
  fireEvent.submit(input.closest('form')!);
  await screen.findByRole('link', { name: 'Block #44' });
  expect(requests).toHaveLength(3);
  expect(requests[0].blocks._and).toBeUndefined();
  expect(requests[0].blocks._or[0].block_hash._ilike).toBe('%new%');
});

test('changing query cancels a pending page and ignores its late response', async () => {
  let completeOld: () => void = () => {};
  let oldSignal: AbortSignal | undefined;
  const requests: number[] = [];
  renderSearch('q=old&type=blocks&page=251', new ApolloLink(operation => new Observable(observer => {
    requests.push(operation.variables.offset);
    if (operation.variables.blocks._or[0].block_hash._ilike === '%old%') {
      oldSignal = operation.getContext().fetchOptions.signal;
      completeOld = () => {
        observer.next({ data: { blocks: [blocks[5000]], transfers: [], deployments: [] } });
        observer.complete();
      };
    } else {
      observer.next({ data: { blocks: [blocks[42]], transfers: [], deployments: [] } });
      observer.complete();
    }
  })));
  await waitFor(() => expect(oldSignal).toBeDefined());
  const input = screen.getByLabelText('Block height or hash, transaction ID, or address');
  fireEvent.change(input, { target: { value: 'new' } });
  fireEvent.submit(input.closest('form')!);
  await screen.findByRole('link', { name: 'Block #42' });
  expect(oldSignal!.aborted).toBe(true);
  expect(requests).toEqual([5000, 0]);
  await act(async () => { completeOld(); });
  expect(screen.queryByRole('link', { name: 'Block #5000' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Block #42' })).toBeInTheDocument();
});

test('filter/order changes reset pagination and clearing the query clears old rows', async () => {
  const requests: any[] = [];
  renderSearch('q=hash&type=blocks&page=251', new ApolloLink(operation => {
    requests.push(operation.variables);
    const transferOnly = operation.variables.transfers._or.length > 0;
    return Observable.of({ data: {
      blocks: transferOnly ? [] : [blocks[operation.variables.offset]],
      transfers: transferOnly ? [{ id: '9007199254740993', deploy_id: 'exact-transfer',
        timestamp: '1700000000000', from_address: 'a', to_address: 'b', status: 'success',
        amount_asi: '18446744073709551616.000000000000000001' }] : [], deployments: [],
    } });
  }));
  await screen.findByRole('link', { name: 'Block #5000' });
  fireEvent.change(screen.getByLabelText('Result order'), { target: { value: 'asc' } });
  await screen.findByRole('link', { name: 'Block #0' });
  expect(requests.at(-1)).toMatchObject({ order: 'asc', offset: 0 });
  fireEvent.click(screen.getByRole('tab', { name: 'Transfers' }));
  const link = await screen.findByRole('link', { name: '18446744073709551616.000000000000000001 ASI Transfer' });
  expect(link.getAttribute('href')).toMatch(/^\/transaction\/exact-transfer\?from=/);
  expect(requests.at(-1).blocks).toEqual({ _or: [] });
  const requestCount = requests.length;
  const input = screen.getByLabelText('Block height or hash, transaction ID, or address');
  fireEvent.change(input, { target: { value: '' } });
  fireEvent.submit(input.closest('form')!);
  expect(screen.getByText('Enter a query or an ASI amount range to search the indexed chain.')).toBeInTheDocument();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  expect(requests).toHaveLength(requestCount);
});

test('links a numeric query to the height overview', async () => {
  renderSearch('q=2045&type=blocks', new ApolloLink(() => Observable.of({ data: {
    blocks: [{ block_hash: 'one', block_number: '2045', timestamp: '1700000000000', proposer: 'p' }],
    transfers: [], deployments: [],
  } })));
  expect(await screen.findByRole('link', { name: /View all blocks at height #2045/ }))
    .toHaveAttribute('href', `/height/2045?from=${encodeURIComponent('/search?q=2045&type=blocks')}`);
});

test('uses a singular result count for one match', async () => {
  renderSearch('q=hash&type=blocks', new ApolloLink(() => Observable.of({ data: {
    blocks: [{ block_hash: 'one', block_number: '1', timestamp: '1700000000000', proposer: 'p' }],
    transfers: [], deployments: [],
  } })));
  expect(await screen.findByText(/Showing 1 result/)).toBeInTheDocument();
  expect(screen.queryByText(/1–1 results/)).not.toBeInTheDocument();
});

test('keeps the absolute result position for a single row on a later page', async () => {
  renderSearch('q=hash&type=blocks&page=2', new ApolloLink(() => Observable.of({ data: {
    blocks: [{ block_hash: 'later', block_number: '21', timestamp: '1700000000000', proposer: 'p' }],
    transfers: [], deployments: [],
  } })));
  expect(await screen.findByText(/Showing result 21/)).toBeInTheDocument();
});

test('runs an amount-range transfer search without a text query', async () => {
  const requests: any[] = [];
  renderSearch('type=transfers&min=0.1&max=2', new ApolloLink(operation => {
    requests.push(operation.variables);
    return Observable.of({ data: { blocks: [], transfers: [], deployments: [] } });
  }));

  await waitFor(() => expect(requests.length).toBeGreaterThan(0));
  expect(requests[0].transfers).toEqual({ _and: [
    { amount_asi: { _gte: '0.1' } },
    { amount_asi: { _lte: '2' } },
  ] });
  expect(await screen.findByText(/for the selected amount range/)).toBeInTheDocument();
  expect(screen.getByLabelText('Minimum ASI amount')).toHaveValue('0.1');
  expect(screen.getByLabelText('Maximum ASI amount')).toHaveValue('2');
});

test('marks unverified transfer results with a neutral badge', async () => {
  renderSearch('q=draft&type=transfers', new ApolloLink(operation => {
    if (operation.operationName === 'GetPendingDeploy') return Observable.of({ data: { pending_deploys: [] } });
    return Observable.of({ data: {
      blocks: [],
      deployments: [],
      transfers: [{
        id: '7', deploy_id: 'draft-deploy', block_number: '42', timestamp: '1700000000000',
        from_address: '1111sender', to_address: '1111receiver', amount_asi: '1', status: 'unverified',
      }],
    } });
  }));
  const link = await screen.findByRole('link', { name: '1 ASI Transfer' });
  expect(link).toHaveAttribute('href', `/transaction/draft-deploy?from=${encodeURIComponent('/search?q=draft&type=transfers')}`);
  expect(await screen.findByText('Unverified')).toHaveAttribute('title', expect.stringContaining('deploy request'));
});

test('shows request failures without retaining the previous results', async () => {
  let request = 0;
  renderSearch('q=hash&type=blocks&order=asc', new ApolloLink(() => new Observable(observer => {
    if (request++ === 0) {
      observer.next({ data: { blocks: blocks.slice(0, 21), transfers: [], deployments: [] } });
      observer.complete();
    } else observer.error(new Error('backend unavailable'));
  })));
  await screen.findByRole('link', { name: 'Block #0' });
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('backend unavailable');
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});

describe('with the production Apollo default options (PR #58 review)', () => {
  const graphQLError = { message: 'canceling statement due to statement timeout' };
  function renderWithDefaults(search: string, result: object) {
    const client = new ApolloClient({ cache: new InMemoryCache(), defaultOptions,
      link: new ApolloLink(() => Observable.of(result)) });
    return render(<ApolloProvider client={client}><MemoryRouter initialEntries={[`/search?${search}`]}>
      <SearchResultsPage />
    </MemoryRouter></ApolloProvider>);
  }

  test.each([
    ['filtered search without data', 'q=hash&type=blocks', { errors: [graphQLError] }],
    ['mixed search without data', 'q=hash&type=all', { errors: [graphQLError] }],
    ['partial data with errors', 'q=hash&type=all',
      { data: { blocks: blocks.slice(0, 3), transfers: null, deployments: [] }, errors: [graphQLError] }],
  ])('reports an HTTP-200 GraphQL error envelope for %s', async (_name, search, result) => {
    renderWithDefaults(search, result);
    expect(await screen.findByRole('alert')).toHaveTextContent('statement timeout');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText(/No results/i)).not.toBeInTheDocument();
  });
});
