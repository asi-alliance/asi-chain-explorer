import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import AddressDeployments, { GET_ADDRESS_DEPLOYMENTS } from './AddressDeployments';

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
  expect(screen.getByRole('link', { name: '#42' })).toHaveAttribute('href', '/height/42');
  expect(screen.getByRole('link', { name: new RegExp(deployId.slice(0, 8)) }))
    .toHaveAttribute('href', `/transaction/${deployId}`);
  expect(useQuery).toHaveBeenCalledWith(
    GET_ADDRESS_DEPLOYMENTS,
    expect.objectContaining({ variables: { address, limit: 50, offset: 0 } })
  );
});
