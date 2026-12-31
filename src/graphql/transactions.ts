import { gql } from '@apollo/client';

export const GET_TRANSACTION_COUNT_SNAPSHOT = gql`
  query GetTransactionCountSnapshot {
    indexer_state(where: { key: { _eq: "transaction_counts_v1" } }, limit: 1) {
      value
    }
  }
`;

export const GET_TRANSACTION_COUNTS = gql`
    query GetTransactionCounts {
        deployments_aggregate {
            aggregate {
                count
            }
        }
        contract_deployments: deployments_aggregate(
            where: { deployment_type: { _eq: "smart_contract" } }
        ) {
            aggregate {
                count
            }
        }
        other_deployments: deployments_aggregate(
            where: {
                _and: [
                    { deployment_type: { _neq: "smart_contract" } }
                    { _not: { transfers: {} } }
                ]
            }
        ) {
            aggregate {
                count
            }
        }
        transfers_aggregate {
            aggregate {
                count
            }
        }
    }
`;

export const SEARCH_TRANSACTIONS = gql`
  query SEARCH_TRANSACTIONS($query: String!) {
        transfers(
            where: {
                _or: [
                    { from_address: { _ilike: $query } }
                    { to_address: { _ilike: $query } }
                    { deploy_id: { _ilike: $query } }
                ]
            }
            limit: 30
            order_by: { created_at: desc }
        ) {
            id
            deploy_id
            from_address
            to_address
            amount_asi
            status
            created_at
            block_number
        }

        deployments(
            where: {
                _or: [
                    { deployer: { _ilike: $query } }
                    { deployer_address: { _ilike: $query } }
                    { deploy_id: { _ilike: $query } }
                    { block_hash: { _ilike: $query } }
                ]
            }
            limit: 30
            order_by: { timestamp: desc }
        ) {
            deploy_id
            deployer
            deployer_address
            deployment_type
            block_number
            timestamp
            errored
            transfers {
                id
            }
        }

        contract_deployments: deployments(
            where: {
                _and: [
                    {
                        _or: [
                            { deployer: { _ilike: $query } }
                            { deployer_address: { _ilike: $query } }
                            { deploy_id: { _ilike: $query } }
                            { block_hash: { _ilike: $query } }
                        ]
                    }
                    { deployment_type: { _eq: "smart_contract" } }
                ]
            }
            limit: 30
            order_by: { timestamp: desc }
        ) {
            deploy_id
            deployer
            deployer_address
            deployment_type
            block_number
            timestamp
            errored
            transfers {
                id
            }
        }

        other_deployments: deployments(
            where: {
                _and: [
                    {
                        _or: [
                            { deployer: { _ilike: $query } }
                            { deployer_address: { _ilike: $query } }
                            { deploy_id: { _ilike: $query } }
                            { block_hash: { _ilike: $query } }
                        ]
                    }
                    { deployment_type: { _neq: "smart_contract" } }
                    { _not: { transfers: {} } }
                ]
            }
            limit: 30
            order_by: { timestamp: desc }
        ) {
            deploy_id
            deployer
            deployer_address
            deployment_type
            block_number
            timestamp
            errored
            transfers {
                id
            }
        }
    }
`;

export const SEARCH_TRANSACTION_COUNTS = gql`
  query SearchTransactionCounts($query: String!) {
    deployments_aggregate(
      where: {
        _or: [
          { deployer: { _ilike: $query } }
          { deployer_address: { _ilike: $query } }
          { deploy_id: { _ilike: $query } }
          { block_hash: { _ilike: $query } }
        ]
      }
    ) {
      aggregate { count }
    }
    contract_deployments_aggregate: deployments_aggregate(
      where: {
        _and: [
          {
            _or: [
              { deployer: { _ilike: $query } }
              { deployer_address: { _ilike: $query } }
              { deploy_id: { _ilike: $query } }
              { block_hash: { _ilike: $query } }
            ]
          }
          { deployment_type: { _eq: "smart_contract" } }
        ]
      }
    ) {
      aggregate { count }
    }
    other_deployments_aggregate: deployments_aggregate(
      where: {
        _and: [
          {
            _or: [
              { deployer: { _ilike: $query } }
              { deployer_address: { _ilike: $query } }
              { deploy_id: { _ilike: $query } }
              { block_hash: { _ilike: $query } }
            ]
          }
          { deployment_type: { _neq: "smart_contract" } }
          { _not: { transfers: {} } }
        ]
      }
    ) {
      aggregate { count }
    }
    transfers_aggregate(
      where: {
        _or: [
          { from_address: { _ilike: $query } }
          { to_address: { _ilike: $query } }
          { deploy_id: { _ilike: $query } }
        ]
      }
    ) {
      aggregate { count }
    }
  }
`;

export const GET_PAGINATED_TRANSACTIONS = gql`
    query GetPaginatedTransactions(
        $deploymentLimit: Int!
        $deploymentOffset: Int!
        $deploymentWhere: deployments_bool_exp!
        $transferLimit: Int!
        $transferOffset: Int!
    ) {
        deployments(
            limit: $deploymentLimit
            offset: $deploymentOffset
            where: $deploymentWhere
            order_by: { timestamp: desc }
        ) {
            deploy_id
            deployer
            deployer_address
            timestamp
            status
            block_number
            errored
        }
        transfers(
            limit: $transferLimit
            offset: $transferOffset
            order_by: { created_at: desc }
        ) {
            id
            deploy_id
            from_address
            to_address
            amount_asi
            status
            block_number
            created_at
        }
    }
`;

export const GET_TRANSACTION_DETAILS = gql`
  query GetTransactionDetails($deployId: String!) {
    deployments(where: { deploy_id: { _eq: $deployId } }) {
      deploy_id
      deployer
      deployer_address
      term
      timestamp
      deployment_type
      phlo_cost
      phlo_price
      phlo_limit
      valid_after_block_number
      status
      block_number
      block_hash
      sig
      sig_algorithm
      errored
      error_message
      created_at
      transfers {
        id
        from_address
        to_address
        amount_asi
        amount_dust
        status
        created_at
      }
      block {
        block_number
        block_hash
        token_decimals
        parent_links {
          parent_hash
          parent_index
        }
        timestamp
        proposer
        deployment_count
        state_hash
        finalization_status
        justifications
        created_at
      }
    }
  }
`;
