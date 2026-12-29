import { Deployment } from '../types';

export type DeployTab = 'deploys' | 'system' | 'failed' | 'justifications' | 'bonds';

export const SYSTEM_DEPLOYMENT_TYPES = [
  'validator_operation',
  'registry_lookup',
  'genesis_mint',
  'genesis_bond',
] as const;

const SYSTEM_TYPE_SET = new Set<string>(SYSTEM_DEPLOYMENT_TYPES);

export const DEPLOYMENT_TYPE_LABELS: Record<string, string> = {
  asi_transfer: 'ASI Transfer',
  validator_operation: 'Validator Operation',
  registry_lookup: 'Registry Lookup',
  smart_contract: 'Contract Call',
  genesis_mint: 'Genesis Mint',
  genesis_bond: 'Genesis Bond',
};

export function isSystemDeployment(deployment: Pick<Deployment, 'deployment_type'>): boolean {
  return Boolean(deployment.deployment_type && SYSTEM_TYPE_SET.has(deployment.deployment_type));
}

export function classifyDeployments(deployments: Deployment[] | undefined): {
  deploys: Deployment[];
  system: Deployment[];
  failed: Deployment[];
} {
  const list = deployments ?? [];
  const failed = list.filter((deployment) => deployment.errored === true);
  const remaining = list.filter((deployment) => deployment.errored !== true);
  return {
    failed,
    system: remaining.filter(isSystemDeployment),
    deploys: remaining.filter((deployment) => !isSystemDeployment(deployment)),
  };
}

export function deploymentTypeLabel(deployment: Pick<Deployment, 'deployment_type' | 'term'>): string {
  if (deployment.deployment_type) {
    return DEPLOYMENT_TYPE_LABELS[deployment.deployment_type] || deployment.deployment_type;
  }
  if (deployment.term) {
    if (deployment.term.includes('ASIVault') && deployment.term.includes('transfer')) {
      return 'ASI Transfer';
    }
    if (deployment.term.includes('validator') || deployment.term.includes('bond')) {
      return 'Validator Operation';
    }
    if (deployment.term.includes('ch_')) {
      return 'Channel Operation';
    }
  }
  return 'Contract Deployment';
}
