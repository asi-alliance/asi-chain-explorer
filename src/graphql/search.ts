import { gql } from '@apollo/client';

export const QUICK_SEARCH = gql`
    query QuickSearch($pattern: String!, $height: bigint!, $sig: String!) {
        blocks(
            where: {
                _or: [
                    { block_hash: { _ilike: $pattern } }
                    { proposer: { _ilike: $pattern } }
                    { block_number: { _eq: $height } }
                ]
            }
            limit: 6
            order_by: { block_number: desc }
        ) {
            block_number
            block_hash
            proposer
            timestamp
            finalization_status
        }

        transfers(
            where: {
                _or: [
                    { deploy_id: { _ilike: $pattern } }
                    { from_address: { _ilike: $pattern } }
                    { to_address: { _ilike: $pattern } }
                    { block_number: { _eq: $height } }
                ]
            }
            limit: 6
            order_by: { timestamp: desc }
        ) {
            id
            deploy_id
            block_number
            timestamp
            from_address
            to_address
            amount_asi
            status
        }

        deployments(
            where: {
                _or: [
                    { deploy_id: { _ilike: $pattern } }
                    { deployer: { _ilike: $pattern } }
                    { deployer_address: { _ilike: $pattern } }
                    { block_number: { _eq: $height } }
                ]
            }
            limit: 6
            order_by: { timestamp: desc }
        ) {
            deploy_id
            block_number
            timestamp
            deployer
            deployer_address
            errored
            deployment_type
        }

        pending_deploys(where: { sig: { _eq: $sig } }, limit: 1) {
            sig
            deployer_address
            timestamp
            is_rejected
            phlo_limit
            phlo_price
            expiration_timestamp
            included_deployment {
                deploy_id
            }
        }

        height_blocks: blocks_aggregate(where: { block_number: { _eq: $height } }) {
            aggregate { count }
        }
    }
`;

export const SEARCH_INDEX = gql`
  query SearchIndex($blocks: blocks_bool_exp!, $transfers: transfers_bool_exp!,
    $deployments: deployments_bool_exp!, $limit: Int!, $offset: Int!, $order: order_by!) {
    blocks(where: $blocks, limit: $limit, offset: $offset, order_by: [{timestamp: $order}, {block_hash: asc}]) {
      block_hash block_number timestamp proposer
    }
    transfers(where: $transfers, limit: $limit, offset: $offset, order_by: [{timestamp: $order}, {id: asc}]) {
      id deploy_id block_hash block_number timestamp from_address to_address
      amount_dust amount_asi token_decimals status
    }
    deployments(where: $deployments, limit: $limit, offset: $offset, order_by: [{timestamp: $order}, {deploy_id: asc}]) {
      deploy_id block_hash block_number timestamp deployer deployer_address errored deployment_type
    }
  }
`;
