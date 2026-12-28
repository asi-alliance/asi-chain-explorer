import { gql } from '@apollo/client';

export const ADDRESS_HISTORY_BOUNDS = gql`
  query AddressHistoryBounds {
    indexer_state(where: {key: {_eq: "last_indexed_block"}}, limit: 1) { value }
    newest: transfers(order_by: {id: desc}, limit: 1) { id }
  }
`;

export const ADDRESS_TRANSFERS = gql`
  query AddressTransfers($where: transfers_bool_exp!, $limit: Int!) {
    transfers(where: $where, order_by: [{block_number: desc}, {id: desc}], limit: $limit) {
      id deploy_id from_address to_address amount_asi block_number status
    }
  }
`;

export const GET_ADDRESS_DEPLOYMENTS = gql`
  query GetAddressDeployments($address: String!, $limit: Int!, $offset: Int!) {
    deployments(
      where: {
        deployer_address: { _eq: $address }
        deployment_type: { _eq: "smart_contract" }
      }
      order_by: [{ timestamp: desc }, { deploy_id: desc }]
      limit: $limit
      offset: $offset
    ) {
      deploy_id
      deployment_type
      timestamp
      block_number
      errored
      status
    }
    deployments_aggregate(
      where: {
        deployer_address: { _eq: $address }
        deployment_type: { _eq: "smart_contract" }
      }
    ) {
      aggregate { count }
    }
  }
`;
