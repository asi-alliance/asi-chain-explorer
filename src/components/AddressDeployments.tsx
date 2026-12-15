import React, { useEffect, useRef, useState } from 'react';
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
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<AddressDeployment[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestedOffset = useRef(0);
  const { data, loading, error, refetch } = useQuery<{
    deployments: AddressDeployment[];
    deployments_aggregate?: { aggregate?: { count?: number } };
  }>(
    GET_ADDRESS_DEPLOYMENTS,
    { variables: { address, limit: LIMIT, offset }, fetchPolicy: 'no-cache' }
  );

  useEffect(() => {
    if (!data?.deployments) return;
    setRows(previous => {
      if (requestedOffset.current === 0) return data.deployments;
      const seen = new Set(previous.map(row => row.deploy_id));
      return [...previous, ...data.deployments.filter(row => !seen.has(row.deploy_id))];
    });
    setLoadingMore(false);
  }, [data]);

  const total = data?.deployments_aggregate?.aggregate?.count ?? rows.length;

  const loadMore = () => {
    if (loadingMore || rows.length >= total) return;
    requestedOffset.current = rows.length;
    setOffset(rows.length);
    setLoadingMore(true);
  };

  const retry = () => {
    requestedOffset.current = 0;
    setOffset(0);
    setRows([]);
    setLoadingMore(false);
    void refetch({ address, limit: LIMIT, offset: 0 });
  };

  return (
    <section className="asi-card address-history address-deployments" aria-labelledby="address-deployments-heading">
      <div className="address-history__header">
        <div>
          <h2 id="address-deployments-heading">Contract deployments</h2>
          <p className="address-history__subtitle">Smart-contract deployments submitted by this address.</p>
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <p className="address-loading" role="status">
          <span className="loading" aria-hidden="true" /> Loading contract deployments:
        </p>
      ) : error ? (
        <div className="address-alert address-alert--history" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>Contract deployments are unavailable.</span>
          <button type="button" className="btn btn-secondary address-retry"
            onClick={retry}>Retry</button>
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
                onClick={loadMore}
                disabled={loadingMore}
              >
                {loadingMore ? 'Loading…' : 'Load more'}
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="address-empty">
          <Inbox size={32} aria-hidden="true" />
          <h3>No contract deployments found.</h3>
          <p>Smart-contract deployments appear here once the indexer processes them.</p>
        </div>
      )}
    </section>
  );
}
