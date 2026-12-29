import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DagNeighbourhood from './DagNeighbourhood';
import { Block } from '../../types';

jest.mock('react-router-dom', () => {
  Object.assign(global, { TextEncoder: require('util').TextEncoder });
  return jest.requireActual('react-router');
});

const block = (overrides: Partial<Block> = {}): Block => ({
  block_number: '12',
  block_hash: 'self',
  timestamp: 1,
  proposer: 'p',
  deployment_count: 0,
  created_at: '2026-01-01T00:00:00Z',
  parent_links: [],
  child_links: [],
  ...overrides,
});

test('labels missing parents on a later height as unindexed', () => {
  render(
    <MemoryRouter>
      <DagNeighbourhood block={block()} />
    </MemoryRouter>,
  );

  expect(screen.getAllByText('None indexed').length).toBeGreaterThan(0);
  expect(screen.queryByText('Genesis')).not.toBeInTheDocument();
});

test('opens extra parents in a dedicated tab', () => {
  const hashes = ['1', '2', '3', '4'].map((digit) => digit.repeat(64));
  render(
    <MemoryRouter>
      <DagNeighbourhood
        block={block({
          parent_links: hashes.map((hash, index) => ({
            parent_hash: hash,
            parent_index: index,
            parent_block: { block_hash: hash, block_number: '11' },
          })),
        })}
      />
    </MemoryRouter>,
  );

  expect(screen.queryByTitle(hashes[3])).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Show all 4 parents' }));
  expect(screen.getByRole('tab', { name: 'Parents (4)' })).toBeInTheDocument();
  expect(screen.getByTitle(hashes[3])).toHaveAttribute('href', `/block/hash/${hashes[3]}`);
});
