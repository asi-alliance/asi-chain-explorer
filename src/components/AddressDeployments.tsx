import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { gql, useQuery } from '@apollo/client';
import { AlertTriangle, ArrowUpRight, Inbox } from 'lucide-react';
import { formatLocalTime, formatRelativeTime } from '../utils/time';
import { getBlockPath } from '../utils/blockPath';

export const GET_ADDRESS_DEPLOYMENTS = gql`
  query GetAddressDeployments($address: String!, $limit: Int!, $offset: Int!) {
    deployments(
      where: {
        deployer_address: { _eq: $address }
        _not: { transfers: {} }
      }
      order_by: { timestamp: desc }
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
        _not: { transfers: {} }
      }
    ) {
      aggregate { count }
    }
  }
`;

export interface AddressDeployment {
  deploy_id: string;
  deployment_type?: string;
  timestamp: string | number;
  block_number: string | number;
  errored?: boolean;
  status?: string;
}

const LIMIT = 50;

const shortId = (id: string) => id.length > 20 ? `${id.slice(0, 8)}…${id.slice(-6)}` : id;

const typeLabel = (value?: string) => value
  ? value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
  : 'Deployment';

export default function AddressDeployments({ address }: { address: string }) {
  const [limit, setLimit] = useState(LIMIT);
  const { data, loading, error, refetch } = useQuery<{
    deployments: AddressDeployment[];
    deployments_aggregate?: { aggregate?: { count?: number } };
  }>(
    GET_ADDRESS_DEPLOYMENTS,
    { variables: { address, limit, offset: 0 }, fetchPolicy: 'no-cache' }
  );
  const rows = data?.deployments ?? [];
  const total = data?.deployments_aggregate?.aggregate?.count ?? rows.length;

  return (
    <section className="asi-card address-history address-deployments" aria-labelledby="address-deployments-heading">
      <div className="address-history__header">
        <div>
          <h2 id="address-deployments-heading">Contract deployments</h2>
          <p className="address-history__subtitle">Deploys by this address without transfer events.</p>
        </div>
      </div>

      {loading ? (
        <p className="address-loading" role="status">
          <span className="loading" aria-hidden="true" /> Loading contract deployments:
        </p>
      ) : error ? (
        <div className="address-alert address-alert--history" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>Contract deployments are unavailable.</span>
          <button type="button" className="btn btn-secondary address-retry"
            onClick={() => void refetch()}>Retry</button>
        </div>
      ) : rows.length ? (
        <>
          <div className="address-table-wrap">
            <table className="address-table" aria-label="Contract deployments">
              <thead>
                <tr>
                  <th scope="col" title="Block height">Height</th>
                  <th scope="col">Type</th>
                  <th scope="col">Transaction</th>
                  <th scope="col">Status</th>
                  <th scope="col">Time</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.deploy_id}>
                    <td className="block-cell">
                      <Link to={getBlockPath(null, row.block_number)}>#{row.block_number}</Link>
                    </td>
                    <td>{typeLabel(row.deployment_type)}</td>
                    <td>
                      <Link
                        className="address-tx-link"
                        to={`/transaction/${encodeURIComponent(row.deploy_id)}`}
                        title={row.deploy_id}
                      >
                        {shortId(row.deploy_id)} <ArrowUpRight size={13} aria-hidden="true" />
                      </Link>
                    </td>
                    <td className={row.errored ? 'text-warning' : 'text-success'}>
                      {row.errored ? 'Failed' : 'Included'}
                    </td>
                    <td title={formatLocalTime(row.timestamp)}>{formatRelativeTime(row.timestamp)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="address-deployments__footer">
            <p className="address-history__subtitle">
              Showing {rows.length} of {total} contract deployments.
            </p>
            {rows.length < total && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setLimit(value => value + LIMIT)}
              >
                Load more
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="address-empty">
          <Inbox size={32} aria-hidden="true" />
          <h3>No contract deployments found.</h3>
          <p>Deploys without transfer events appear here once the indexer processes them.</p>
        </div>
      )}
    </section>
  );
}
