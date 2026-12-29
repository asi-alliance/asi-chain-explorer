export type BlockStatusLabel = 'Finalized' | 'In DAG' | 'Unknown';

export function isFinalized(status?: string | null): boolean {
  return status === 'finalized';
}

export function blockStatusLabel(status?: string | null): BlockStatusLabel {
  if (!status) return 'Unknown';
  return isFinalized(status) ? 'Finalized' : 'In DAG';
}

export interface LifecycleStep {
  id: 'proposed' | 'accepted' | 'finalized';
  label: string;
  timestamp: string | number | null;
}

export function blockLifecycle(
  timestamp: string | number,
  status?: string | null,
): LifecycleStep[] {
  const steps: LifecycleStep[] = [
    { id: 'proposed', label: 'Proposed', timestamp },
    { id: 'accepted', label: 'Accepted into DAG', timestamp: null },
  ];
  if (isFinalized(status)) {
    steps.push({ id: 'finalized', label: 'Finalized', timestamp: null });
  }
  return steps;
}
