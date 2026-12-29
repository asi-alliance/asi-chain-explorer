import { formatBlockSize, formatLocalDate, shortenKey, truncateHash } from './blockDisplay';

test('truncates hashes and validator keys without dropping short values', () => {
  expect(truncateHash('abcd')).toBe('abcd');
  expect(truncateHash('a'.repeat(64))).toBe(`${'a'.repeat(8)}…${'a'.repeat(6)}`);
  expect(shortenKey('04' + 'b'.repeat(128))).toBe(`04${'b'.repeat(6)}…${'b'.repeat(8)}`);
});

test('formats block size from numeric strings', () => {
  expect(formatBlockSize('2048')).toBe('2.05 KB');
  expect(formatBlockSize(null)).toBe('N/A');
});

test('formats local dates through the shared millisecond helper', () => {
  expect(formatLocalDate('1762000000000')).not.toBe('Invalid date');
  expect(formatLocalDate('not-a-time')).toBe('Unknown time');
});
