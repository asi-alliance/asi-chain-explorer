import { formatCompactCount } from "./counts";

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
