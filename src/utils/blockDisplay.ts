import { formatLocalTime } from './time';

export function truncateHash(value: string, head = 8, tail = 6): string {
  if (!value || value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

export function shortenKey(key: string): string {
  if (!key || key.length <= 20) return key;
  return `${key.slice(0, 8)}…${key.slice(-8)}`;
}

export function formatBlockSize(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return 'N/A';
  const size = Number(value);
  if (!Number.isFinite(size) || size < 0) return 'N/A';
  if (size < 1000) return `${size} B`;
  if (size < 1_000_000) return `${(size / 1000).toFixed(2)} KB`;
  return `${(size / 1_000_000).toFixed(2)} MB`;
}

export function formatLocalDate(timestamp: string | number): string {
  return formatLocalTime(timestamp);
}
