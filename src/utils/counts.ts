const UNITS: Array<{ threshold: number; suffix: string }> = [
  { threshold: 1_000_000_000_000, suffix: "T" },
  { threshold: 1_000_000_000, suffix: "B" },
  { threshold: 1_000_000, suffix: "M" },
  { threshold: 1_000, suffix: "K" },
];

/**
 * Formats a large count as a compact lower bound with a plus sign, because the
 * displayed number is truncated rather than rounded. Counts below 1,000 stay
 * exact. Keep the exact total in a tooltip when using this in the UI.
 */
export function formatCompactCount(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const count = Math.max(0, Math.trunc(value));
  if (count < 1_000) return count.toLocaleString("en-US");

  const unit = UNITS.find(({ threshold }) => count >= threshold)!;
  // One decimal place, truncated so "25.5M+" never overstates the total.
  const scaled = Math.floor((count / unit.threshold) * 10) / 10;
  const text = Number.isInteger(scaled) ? scaled.toFixed(0) : scaled.toFixed(1);
  return `${text}${unit.suffix}+`;
}
