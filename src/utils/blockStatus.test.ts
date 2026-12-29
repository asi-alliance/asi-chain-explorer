import { blockLifecycle, blockStatusClass, blockStatusLabel, isFinalized } from './blockStatus';

describe('blockStatusLabel', () => {
  it('maps finalized to Confirmed and every other known status to Unfinalized', () => {
    expect(blockStatusLabel('finalized')).toBe('Confirmed');
    expect(blockStatusLabel('unfinalized')).toBe('Unfinalized');
    expect(blockStatusClass('finalized')).toBe('is-finalized');
    expect(blockStatusClass('unfinalized')).toBe('is-pending');
    expect(isFinalized('finalized')).toBe(true);
    expect(isFinalized('unfinalized')).toBe(false);
  });

  it('returns Unknown when the indexer omitted the status', () => {
    expect(blockStatusLabel(undefined)).toBe('Unknown');
    expect(blockStatusLabel(null)).toBe('Unknown');
    expect(blockStatusClass(undefined)).toBe('is-unknown');
  });
});

describe('blockLifecycle', () => {
  it('uses the indexer created_at for DAG acceptance and omits a confirmed timestamp', () => {
    expect(blockLifecycle(1_762_000_000_000, 'unfinalized', '2026-01-01T00:00:00Z')).toEqual([
      { id: 'proposed', label: 'Proposed', timestamp: 1_762_000_000_000 },
      { id: 'accepted', label: 'Accepted into DAG', timestamp: '2026-01-01T00:00:00Z' },
    ]);
  });

  it('adds a Confirmed step without a timestamp only when the block is finalized', () => {
    expect(blockLifecycle('1762000000000', 'finalized')).toEqual([
      { id: 'proposed', label: 'Proposed', timestamp: '1762000000000' },
      { id: 'accepted', label: 'Accepted into DAG', timestamp: null },
      { id: 'confirmed', label: 'Confirmed', timestamp: null },
    ]);
  });
});
