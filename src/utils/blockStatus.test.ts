import { blockLifecycle, blockStatusLabel, isFinalized } from './blockStatus';

describe('blockStatusLabel', () => {
  it('maps finalized to Finalized and every other known status to In DAG', () => {
    expect(blockStatusLabel('finalized')).toBe('Finalized');
    expect(blockStatusLabel('unfinalized')).toBe('In DAG');
    expect(isFinalized('finalized')).toBe(true);
    expect(isFinalized('unfinalized')).toBe(false);
  });

  it('returns Unknown when the indexer omitted the status', () => {
    expect(blockStatusLabel(undefined)).toBe('Unknown');
    expect(blockStatusLabel(null)).toBe('Unknown');
  });
});

describe('blockLifecycle', () => {
  it('keeps proposal time and omits invented accepted or finalized timestamps', () => {
    expect(blockLifecycle(1_762_000_000_000, 'unfinalized')).toEqual([
      { id: 'proposed', label: 'Proposed', timestamp: 1_762_000_000_000 },
      { id: 'accepted', label: 'Accepted into DAG', timestamp: null },
    ]);
  });

  it('adds a Finalized step without a timestamp only when the block is finalized', () => {
    expect(blockLifecycle('1762000000000', 'finalized')).toEqual([
      { id: 'proposed', label: 'Proposed', timestamp: '1762000000000' },
      { id: 'accepted', label: 'Accepted into DAG', timestamp: null },
      { id: 'finalized', label: 'Finalized', timestamp: null },
    ]);
  });
});
