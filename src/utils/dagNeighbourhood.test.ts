import { Block } from '../types';
import {
  collapseNeighbours,
  listChildNeighbours,
  listParentNeighbours,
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
  it('orders parents by parent_index and marks parent_index 0 as the main link', () => {
    const parents = listParentNeighbours(block({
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
    }));

    expect(parents.map((node) => node.hash)).toEqual(['main', 'secondary']);
    expect(parents[0].isMainLink).toBe(true);
    expect(parents[1].isMainLink).toBe(false);
    expect(parents[0].height).toBe('9');
  });

  it('keeps an unindexed parent clickable with only the hash', () => {
    const parents = listParentNeighbours(block({
      parent_links: [{ parent_hash: 'missing', parent_index: 0, parent_block: null }],
    }));

    expect(parents).toEqual([
      {
        hash: 'missing',
        height: null,
        parentIndex: 0,
        isMainLink: true,
        proposer: undefined,
        timestamp: undefined,
        finalizationStatus: undefined,
      },
    ]);
  });
});

describe('listChildNeighbours', () => {
  it('reads child hashes and heights from child_links', () => {
    const children = listChildNeighbours(block({
      child_links: [
        {
          parent_hash: 'self',
          parent_index: 0,
          block_hash: 'child',
          child_block: { block_hash: 'child', block_number: '11' },
        },
      ],
    }));

    expect(children[0].hash).toBe('child');
    expect(children[0].height).toBe('11');
  });
});

describe('collapseNeighbours', () => {
  const nodes = ['a', 'b', 'c', 'd'].map((hash, index) => ({
    hash,
    height: '9',
    parentIndex: index,
    isMainLink: index === 0,
  }));

  it('shows three neighbours until the list is expanded', () => {
    expect(collapseNeighbours(nodes, false).visible.map((node) => node.hash)).toEqual(['a', 'b', 'c']);
    expect(collapseNeighbours(nodes, false).hidden.map((node) => node.hash)).toEqual(['d']);
    expect(collapseNeighbours(nodes, true).visible).toHaveLength(4);
  });
});
