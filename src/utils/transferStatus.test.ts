import { transferStatusView } from './transferStatus';

test.each([
  ['success', 'Success'],
  ['genesis_mint', 'Genesis Allocation'],
  ['genesis_bond', 'Genesis Bond'],
])('treats indexer movement status %s as completed (issue #66)', (status, label) => {
  expect(transferStatusView(status)).toEqual({ label, completed: true, tone: 'success' });
});

test('shows an unverified source-derived transfer as neutral, not failed', () => {
  expect(transferStatusView('unverified')).toEqual({
    label: 'Unverified',
    completed: false,
    tone: 'neutral',
  });
});

test.each([
  ['failed', 'failed', 'error'],
  ['unexpected_status', 'unexpected_status', 'neutral'],
  ['', 'Unknown', 'neutral'],
  [null, 'Unknown', 'neutral'],
  [undefined, 'Unknown', 'neutral'],
  ['toString', 'toString', 'neutral'],
])('shows status %p as %s without marking it completed', (status, label, tone) => {
  expect(transferStatusView(status)).toEqual({ label, completed: false, tone });
});
