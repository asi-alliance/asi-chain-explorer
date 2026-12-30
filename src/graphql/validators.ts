import { gql } from '@apollo/client';

export const GET_VALIDATOR_HISTORY = gql`
  query GetValidatorHistory($blockNumber: bigint) {
    blocks(where: { block_number: { _eq: $blockNumber } }, order_by: {block_hash: asc}) {
      block_number
      timestamp
      block_hash
      proposer
      validator_bonds(order_by: [{stake: desc}, {validator_public_key: asc}]) {
        id block_hash block_number stake token_decimals validator_public_key
      }
    }
  }
`;

