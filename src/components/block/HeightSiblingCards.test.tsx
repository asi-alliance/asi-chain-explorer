import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HeightSiblingCards from './HeightSiblingCards';
import { Block } from '../../types';

jest.mock('react-router-dom', () => {
  Object.assign(global, { TextEncoder: require('util').TextEncoder });
  return jest.requireActual('react-router');
});

const sibling: Block = {
  block_number: '12',
  block_hash: 'a'.repeat(64),
  timestamp: 1_762_000_000_000,
  proposer: `04${'b'.repeat(128)}`,
  deployment_count: 2,
  created_at: '2026-01-01T00:00:00Z',
  finalization_status: 'finalized',
};

test('labels a finalized sibling as Confirmed and truncates the hash', () => {
  render(
    <MemoryRouter>
      <HeightSiblingCards siblings={[sibling]} statusFilter="all" />
    </MemoryRouter>,
  );

  expect(screen.getByText('Confirmed')).toBeInTheDocument();
  expect(screen.getByTitle(sibling.block_hash)).toHaveTextContent(
    `${'a'.repeat(12)}…${'a'.repeat(10)}`,
  );
});
