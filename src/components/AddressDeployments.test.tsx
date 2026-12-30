import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { print } from 'graphql';
import AddressDeployments from './AddressDeployments';
import { GET_ADDRESS_DEPLOYMENTS } from '../graphql/address';

jest.mock('@apollo/client', () => ({
  ...jest.requireActual('@apollo/client'),
  useQuery: jest.fn(),
}));
jest.mock('react-router-dom', () => {
  Object.assign(global, { TextEncoder: require('util').TextEncoder });
  // CRA's Jest resolver predates react-router-dom's react-router/dom export.
  return jest.requireActual('react-router');
});

const address = '1111' + 'a'.repeat(40);
const deployId = 'a'.repeat(130);

test('lists contract deployments for the address and links them', () => {
  (useQuery as jest.Mock).mockReturnValue({
    data: {
      deployments: [{
        deploy_id: deployId,
        deployment_type: 'smart_contract',
        timestamp: String(Date.now() - 60_000),
        block_number: '42',
        errored: false,
        status: 'included',
      }],
      deployments_aggregate: { aggregate: { count: 1 } },
    },
    loading: false,
  });

  render(
    <MemoryRouter>
      <AddressDeployments address={address} />
    </MemoryRouter>
  );

  expect(screen.getByRole('heading', { name: 'Contract deployments' })).toBeInTheDocument();
  expect(screen.getByText('Smart Contract')).toBeInTheDocument();
  expect(screen.getByText('Showing 1 of 1 contract deployments.')).toBeInTheDocument();
  const queryText = print(GET_ADDRESS_DEPLOYMENTS);
  expect(queryText).toContain('deployment_type: {_eq: "smart_contract"}');
  expect(queryText).not.toContain('_not: {transfers: {}}');
  expect(screen.getByRole('link', { name: '#42' })).toHaveAttribute('href', '/height/42?from=%2F');
  expect(screen.getByRole('link', { name: new RegExp(deployId.slice(0, 8)) }))
    .toHaveAttribute('href', `/transaction/${deployId}?from=%2F`);
  expect(useQuery).toHaveBeenCalledWith(
    GET_ADDRESS_DEPLOYMENTS,
    expect.objectContaining({ variables: { address, limit: 50, offset: 0 } })
  );
});

test('shows the exact contract-deployment total and loads the next page', async () => {
  const all = Array.from({ length: 51 }, (_, index) => ({
    deploy_id: `${String(index).padStart(3, '0')}${'b'.repeat(127)}`,
    deployment_type: 'smart_contract',
    timestamp: String(Date.now() - index * 1000),
    block_number: String(100 - index),
    errored: false,
    status: 'included',
  }));
  const pages = new Map<number, { data: any; loading: boolean }>();
  (useQuery as jest.Mock).mockImplementation((_query, options: any) => {
    const offset = options.variables.offset;
    if (!pages.has(offset)) {
      pages.set(offset, {
        data: {
          deployments: all.slice(offset, offset + options.variables.limit),
          deployments_aggregate: { aggregate: { count: all.length } },
        },
        loading: false,
      });
    }
    return pages.get(offset);
  });

  render(
    <MemoryRouter>
      <AddressDeployments address={address} />
    </MemoryRouter>
  );

  expect(screen.getByText('Showing 50 of 51 contract deployments.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Load more' }));

  expect(await screen.findByText('Showing 51 of 51 contract deployments.')).toBeInTheDocument();
  expect(useQuery).toHaveBeenLastCalledWith(
    GET_ADDRESS_DEPLOYMENTS,
    expect.objectContaining({ variables: { address, limit: 50, offset: 50 } })
  );
});
test('shows a retry action when contract deployments fail', () => {
  const refetch = jest.fn();
  (useQuery as jest.Mock).mockReturnValue({
    data: undefined,
    loading: false,
    error: new Error('down'),
    refetch,
  });

  render(
    <MemoryRouter>
      <AddressDeployments address={address} />
    </MemoryRouter>
  );

  expect(screen.getByRole('alert')).toHaveTextContent('Contract deployments are unavailable.');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

