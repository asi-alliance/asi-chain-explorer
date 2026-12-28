import { gql } from '@apollo/client';

export const EXPORT_RECENT_BLOCKS = gql`
    query GetBlocksForCSV {
        blocks(limit: 5000) {
            block_number
            timestamp
            block_hash
            created_at
            deployment_count
            extra_bytes
            fault_tolerance
            finalization_status
            parent_links {
                parent_hash
                parent_index
            }
            pre_state_hash
            proposer
            seq_num
            shard_id
            sig
            sig_algorithm
            state_hash
            state_root_hash
            version
        }
}
`;

export const EXPORT_RECENT_DEPLOYMENTS = gql`
query GetDeploymentsCSV {
    deployments(limit: 5000) {
        deploy_id
        block_number
        timestamp
        block_hash
        created_at
        sig
        sig_algorithm
        deployer
        deployment_type
        phlo_cost
        phlo_limit
        phlo_price
        status
        valid_after_block_number
        errored
        error_message
    }
}
`;

export const EXPORT_RECENT_TRANSFERS = gql`
query GetTransfersCSV {
    transfers(limit: 5000) {
        id
        deploy_id
        block_number
        timestamp
        created_at
        status
        amount_asi
        amount_dust
        token_decimals
        from_address
        from_public_key
        to_address
    }
}
`;
