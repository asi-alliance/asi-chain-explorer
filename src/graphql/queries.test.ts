import { print } from 'graphql';
import { GET_BLOCK_DEPLOYMENTS, GET_BLOCK_DETAILS } from './queries';

test('GetBlockDetails requests parent and child neighbour fields', () => {
  const query = print(GET_BLOCK_DETAILS);

  expect(query).toContain('parent_block');
  expect(query).toContain('child_block');
  expect(query).toContain('fragment NeighbourBlockFragment on blocks');
  expect(query).toMatch(/parent_links \{[\s\S]*parent_block \{[\s\S]*\.\.\.NeighbourBlockFragment/);
  expect(query).toMatch(/child_links \{[\s\S]*child_block \{[\s\S]*\.\.\.NeighbourBlockFragment/);
  expect(query).toMatch(
    /fragment NeighbourBlockFragment on blocks \{[\s\S]*block_hash[\s\S]*block_number[\s\S]*proposer[\s\S]*timestamp[\s\S]*finalization_status/,
  );
  expect(query).not.toMatch(/deployments \{/);
});

test('GetBlockDeployments pages deployments for one block hash', () => {
  const query = print(GET_BLOCK_DEPLOYMENTS);
  expect(query).toContain('query GetBlockDeployments');
  expect(query).toContain('block_hash: {_eq: $blockHash}');
  expect(query).toContain('limit: $limit');
  expect(query).toContain('offset: $offset');
  expect(query).toContain('deployments_aggregate');
});
