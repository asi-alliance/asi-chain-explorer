const UNITS: Array<{ threshold: number; suffix: string }> = [
  { threshold: 1_000_000_000_000, suffix: "T" },
  { threshold: 1_000_000_000, suffix: "B" },
  { threshold: 1_000_000, suffix: "M" },
  { threshold: 1_000, suffix: "K" },
];

export interface TransactionCounts {
  deployments: number;
  contracts: number;
  other: number;
  transfers: number;
}

// metrics-cron refreshes every three minutes. Allow one missed refresh.
const MAX_AGE_MS = 6 * 60_000;

export function readTransactionCounts(
  value: string | undefined,
  now = Date.now(),
): (TransactionCounts & { as_of_ms: number }) | null {
  if (!value) return null;
  try {
    const counts = JSON.parse(value);
    if (!counts || !Number.isSafeInteger(counts.as_of_ms)) return null;
    const age = now - counts.as_of_ms;
    if (age < -30_000 || age > MAX_AGE_MS) return null;
    const { deployments, contracts, other, transfers } = counts;
    if (![deployments, contracts, other, transfers].every(n => Number.isSafeInteger(n) && n >= 0)) {
      return null;
    }
    // Contract and other deploys are disjoint. A deploy may have many transfers.
    return contracts + other <= deployments ? counts : null;
  } catch {
    return null;
  }
}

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
