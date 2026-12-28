import { gql } from '@apollo/client';

export const GET_STATS = gql`
    query GetStats($hours: Int!, $divisions: Int!) {
        get_network_metrics(
            args: { p_range_hours: $hours, p_divisions: $divisions }
        ) {
            bucket_start
            bucket_end
            avg_block_time_seconds
            avg_tps
            deployments_count
            transfers_count
        }

        network_stats(limit: 1, order_by: { id: desc }) {
            id
            total_validators
            active_validators
            validators_in_quarantine
            consensus_participation
            consensus_status
            block_number
            timestamp
        }

        blocks(limit: 1, order_by: { block_number: desc }) {
            block_hash
            block_number
        }
    }
`;

export const GET_PEAK_TPS = gql`
    query GetPeakTps($hours: Int!, $windowSeconds: Int!) {
        get_peak_tps(
            args: { p_range_hours: $hours, p_window_seconds: $windowSeconds }
        ) {
            peak_tps
            window_start
            window_end
            deployments_count
            window_seconds
        }
    }
`;
