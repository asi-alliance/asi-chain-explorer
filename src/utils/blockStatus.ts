export type BlockStatusLabel = 'Confirmed' | 'Unfinalized' | 'Unknown';

export function isFinalized(status?: string | null): boolean {
  return status === 'finalized';
}

export function blockStatusLabel(status?: string | null): BlockStatusLabel {
  if (!status) return 'Unknown';
  return isFinalized(status) ? 'Confirmed' : 'Unfinalized';
}

export function blockStatusClass(
  status?: string | null,
): 'is-finalized' | 'is-pending' | 'is-unknown' {
  const label = blockStatusLabel(status);
  if (label === 'Confirmed') return 'is-finalized';
  if (label === 'Unfinalized') return 'is-pending';
  return 'is-unknown';
}

export interface LifecycleStep {
  id: 'proposed' | 'accepted' | 'confirmed';
  label: string;
  timestamp: string | number | null;
}

export function blockLifecycle(
  timestamp: string | number,
  status?: string | null,
  indexedAt?: string | null,
): LifecycleStep[] {
  const steps: LifecycleStep[] = [
    { id: 'proposed', label: 'Proposed', timestamp },
    { id: 'accepted', label: 'Accepted into DAG', timestamp: indexedAt || null },
  ];
  if (isFinalized(status)) {
    steps.push({ id: 'confirmed', label: 'Confirmed', timestamp: null });
  }
  return steps;
}
