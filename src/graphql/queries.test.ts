import { print } from 'graphql';
import { GET_BLOCK_DETAILS } from './queries';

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
});
