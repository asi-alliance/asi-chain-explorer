import { Block } from '../types';
import {
  collapseNeighbours,
  listChildNeighbours,
  listParentNeighbours,
  parentEmptyLabel,
} from './dagNeighbourhood';

const block = (overrides: Partial<Block> = {}): Block => ({
  block_number: 10,
  block_hash: 'self',
  timestamp: 1,
  proposer: 'p',
  deployment_count: 0,
  created_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

describe('listParentNeighbours', () => {
  it('orders parents by parent_index and marks parent_index 0 as the primary link', () => {
    const parents = listParentNeighbours(
      block({
        parent_links: [
          {
            parent_hash: 'secondary',
            parent_index: 1,
            parent_block: { block_hash: 'secondary', block_number: '9' },
          },
          {
            parent_hash: 'main',
            parent_index: 0,
            parent_block: { block_hash: 'main', block_number: 9, proposer: 'v' },
          },
        ],
      }),
    );

    expect(parents.map((node) => node.hash)).toEqual(['main', 'secondary']);
    expect(parents[0].isPrimaryLink).toBe(true);
    expect(parents[1].isPrimaryLink).toBe(false);
    expect(parents[0].height).toBe('9');
  });

  it('keeps an unindexed parent clickable with only the hash', () => {
    const parents = listParentNeighbours(
      block({
        parent_links: [{ parent_hash: 'missing', parent_index: 0, parent_block: null }],
      }),
    );

    expect(parents).toEqual([
      {
        hash: 'missing',
        height: null,
        parentIndex: 0,
        isPrimaryLink: true,
        proposer: undefined,
        timestamp: undefined,
        finalizationStatus: undefined,
      },
    ]);
  });
});

describe('listChildNeighbours', () => {
  it('orders children by height, then hash, and ignores parent_index', () => {
    const children = listChildNeighbours(
      block({
        child_links: [
          {
            parent_hash: 'self',
            parent_index: 0,
            block_hash: 'later',
            child_block: { block_hash: 'later', block_number: '12' },
          },
          {
            parent_hash: 'self',
            parent_index: 2,
            block_hash: 'early-b',
            child_block: { block_hash: 'early-b', block_number: '11' },
          },
          {
            parent_hash: 'self',
            parent_index: 1,
            block_hash: 'early-a',
            child_block: { block_hash: 'early-a', block_number: '11' },
          },
        ],
      }),
    );

    expect(children.map((node) => node.hash)).toEqual(['early-a', 'early-b', 'later']);
    expect(children[2].height).toBe('12');
  });
});

describe('collapseNeighbours', () => {
  const nodes = ['a', 'b', 'c', 'd'].map((hash, index) => ({
    hash,
    height: '9',
    parentIndex: index,
    isPrimaryLink: index === 0,
  }));

  it('shows three neighbours until the list is expanded', () => {
    expect(collapseNeighbours(nodes, false).visible.map((node) => node.hash)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(collapseNeighbours(nodes, false).hidden.map((node) => node.hash)).toEqual(['d']);
    expect(collapseNeighbours(nodes, true).visible).toHaveLength(4);
  });
});

describe('parentEmptyLabel', () => {
  it('labels height 0 as Genesis and later empty parents as unindexed', () => {
    expect(parentEmptyLabel(block({ block_number: '0' }), 0)).toBe('Genesis');
    expect(parentEmptyLabel(block({ block_number: '12' }), 0)).toBe('None indexed');
  });
});
