import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BlockSidePanels from './BlockSidePanels';
import { Block } from '../../types';

jest.mock('react-router-dom', () => {
  Object.assign(global, { TextEncoder: require('util').TextEncoder });
  return jest.requireActual('react-router');
});

const block: Block = {
  block_number: '12',
  block_hash: 'a'.repeat(64),
  timestamp: 1_762_000_000_000,
  proposer: `04${'b'.repeat(128)}`,
  deployment_count: 0,
  created_at: '2026-01-01T00:00:00Z',
  version: 1,
  extra_bytes: 'abcd',
  state_hash: 's'.repeat(64),
  state_root_hash: 'r'.repeat(64),
  pre_state_hash: 'p'.repeat(64),
  sig: 'g'.repeat(64),
};

test('shows version, both post-state hashes, and copy actions', () => {
  render(
    <MemoryRouter>
      <BlockSidePanels
        block={block}
        siblings={[block]}
        siblingTotal={1}
        hasMoreSiblings={false}
        onLoadMoreSiblings={() => undefined}
      />
    </MemoryRouter>,
  );

  expect(screen.getByText('Version').nextElementSibling).toHaveTextContent('1');
  expect(screen.getByText('State Hash')).toBeInTheDocument();
  expect(screen.getByText('State Root Hash')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Copy state hash' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Copy state root hash' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Copy signature' })).toBeInTheDocument();
  expect(screen.getByText('abcd')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Lifecycle' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'At this height' })).toBeInTheDocument();
});
