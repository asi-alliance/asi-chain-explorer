import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BlockDeployPanel from './BlockDeployPanel';
import { Block, Deployment } from '../../types';

jest.mock('react-router-dom', () => {
  Object.assign(global, { TextEncoder: require('util').TextEncoder });
  return jest.requireActual('react-router');
});

const deploy = (overrides: Partial<Deployment> = {}): Deployment => ({
  deploy_id: 'd'.repeat(130),
  deployer: '04aa',
  term: 'Nil',
  timestamp: 1,
  errored: false,
  created_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

const block = (overrides: Partial<Block> = {}): Block => ({
  block_number: '10',
  block_hash: 'a'.repeat(64),
  timestamp: 1,
  proposer: 'p',
  deployment_count: 1,
  created_at: '2026-01-01T00:00:00Z',
  deployments: [deploy()],
  ...overrides,
});

test('opens Rejected deploys and shows Rholang from the row', () => {
  render(
    <MemoryRouter>
      <BlockDeployPanel
        block={block({
          deployments: [
            deploy({ deploy_id: 'u'.repeat(130), term: 'contract @"ok"!(Nil)' }),
            deploy({
              deploy_id: 'f'.repeat(130),
              errored: true,
              error_message: 'boom',
              term: 'contract @"bad"!(Nil)',
            }),
          ],
        })}
        loadedCount={2}
        totalCount={2}
        loading={false}
        error={false}
        hasMore={false}
        onLoadMore={() => undefined}
      />
    </MemoryRouter>,
  );

  fireEvent.click(screen.getByRole('tab', { name: 'Rejected (1)' }));
  expect(
    screen.getByText('Included deployments that failed during execution.'),
  ).toBeInTheDocument();
  expect(screen.getByText('boom')).toBeInTheDocument();
  fireEvent.click(screen.getByText('View Rholang Code'));
  expect(screen.getByText('contract @"bad"!(Nil)')).toBeInTheDocument();
});

test('moves between tabs with arrow keys', () => {
  render(
    <MemoryRouter>
      <BlockDeployPanel
        block={block()}
        loadedCount={1}
        totalCount={1}
        loading={false}
        error={false}
        hasMore={false}
        onLoadMore={() => undefined}
      />
    </MemoryRouter>,
  );

  const deploys = screen.getByRole('tab', { name: 'Deploys (1)' });
  deploys.focus();
  fireEvent.keyDown(deploys.parentElement as HTMLElement, { key: 'ArrowRight' });
  expect(screen.getByRole('tab', { name: 'System (0)' })).toHaveAttribute('aria-selected', 'true');
});
