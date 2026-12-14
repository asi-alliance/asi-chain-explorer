// Confirmed ledger movements use these statuses; unverified rows are source-derived
// transfer requests stored when replay extraction is disabled.
const MOVEMENT_LABELS: Record<string, string> = {
  success: 'Success',
  genesis_mint: 'Genesis Allocation',
  genesis_bond: 'Genesis Bond',
};

const NEUTRAL_LABELS: Record<string, string> = {
  unverified: 'Unverified',
};

export type TransferStatusTone = 'success' | 'neutral' | 'error';

export interface TransferStatusView {
  label: string;
  completed: boolean;
  tone: TransferStatusTone;
}

export function isUnverifiedStatus(status: unknown): boolean {
  return status === 'unverified';
}

export function transferStatusView(status: unknown): TransferStatusView {
  if (typeof status === 'string' && Object.prototype.hasOwnProperty.call(MOVEMENT_LABELS, status)) {
    return { label: MOVEMENT_LABELS[status], completed: true, tone: 'success' };
  }
  if (typeof status === 'string' && Object.prototype.hasOwnProperty.call(NEUTRAL_LABELS, status)) {
    return { label: NEUTRAL_LABELS[status], completed: false, tone: 'neutral' };
  }
  return {
    label: typeof status === 'string' && status !== '' ? status : 'Unknown',
    completed: false,
    tone: status === 'failed' ? 'error' : 'neutral',
  };
}
