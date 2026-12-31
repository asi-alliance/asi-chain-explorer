import { formatCompactCount, readTransactionCounts } from "./counts";

test.each([
  [0, "0"],
  [51, "51"],
  [999, "999"],
  [1_000, "1K+"],
  [1_234, "1.2K+"],
  [150_000, "150K+"],
  [316_565, "316.5K+"],
  [999_999, "999.9K+"],
  [1_000_000, "1M+"],
  [1_050_000, "1M+"],
  [25_543_210, "25.5M+"],
  [1_234_567_890, "1.2B+"],
  [2_000_000_000_000, "2T+"],
])("formats %p as %s", (value, expected) => {
  expect(formatCompactCount(value)).toBe(expected);
});

test("uses a dash for non-finite counts instead of NaN", () => {
  expect(formatCompactCount(Number.NaN)).toBe("—");
  expect(formatCompactCount(Number.POSITIVE_INFINITY)).toBe("—");
});

const now = 1_798_000_000_000;
const snapshot = { as_of_ms: now, deployments: 12, contracts: 2, other: 0, transfers: 25 };

test('accepts multiple transfers per deploy and a single missed refresh', () => {
  expect(readTransactionCounts(JSON.stringify(snapshot), now + 360_000)).toEqual(snapshot);
});

test.each([
  undefined, 'broken', 'null', '{}',
  JSON.stringify({ ...snapshot, as_of_ms: now - 360_001 }),
  JSON.stringify({ ...snapshot, as_of_ms: now + 30_001 }),
  JSON.stringify({ ...snapshot, other: 11 }),
  JSON.stringify({ ...snapshot, contracts: -1 }),
  JSON.stringify({ ...snapshot, transfers: 1.5 }),
  JSON.stringify({ ...snapshot, transfers: Number.MAX_SAFE_INTEGER + 1 }),
  JSON.stringify({ ...snapshot, deployments: '12' }),
])('rejects unusable count snapshots (%p)', value => {
  expect(readTransactionCounts(value, now)).toBeNull();
});
