import { Deployment } from '../types';
import { classifyDeployments, deploymentTypeLabel, isSystemDeployment } from './deployTabs';

function deploy(overrides: Partial<Deployment> = {}): Deployment {
  return {
    deploy_id: 'd1',
    deployer: '04aa',
    term: 'Nil',
    timestamp: 1,
    errored: false,
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('classifyDeployments', () => {
  it('splits user deploys, system deploys, and failed included deploys', () => {
    const user = deploy({ deploy_id: 'user', deployment_type: 'asi_transfer' });
    const contract = deploy({ deploy_id: 'contract', deployment_type: 'smart_contract' });
    const other = deploy({ deploy_id: 'other', deployment_type: 'custom_type' });
    const system = deploy({ deploy_id: 'system', deployment_type: 'validator_operation' });
    const failedUser = deploy({ deploy_id: 'failed-user', deployment_type: 'smart_contract', errored: true });
    const failedSystem = deploy({ deploy_id: 'failed-system', deployment_type: 'genesis_mint', errored: true });

    expect(classifyDeployments([user, contract, other, system, failedUser, failedSystem])).toEqual({
      deploys: [user, contract, other],
      system: [system],
      failed: [failedUser, failedSystem],
    });
  });

  it('treats missing deployments as empty tabs', () => {
    expect(classifyDeployments(undefined)).toEqual({ deploys: [], system: [], failed: [] });
  });
});

describe('deploymentTypeLabel', () => {
  it('uses the indexed type when present', () => {
    expect(deploymentTypeLabel({ deployment_type: 'registry_lookup', term: 'Nil' })).toBe('Registry Lookup');
    expect(isSystemDeployment({ deployment_type: 'genesis_bond' })).toBe(true);
    expect(isSystemDeployment({ deployment_type: 'asi_transfer' })).toBe(false);
  });
});
