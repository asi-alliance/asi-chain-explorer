import React, {
    useState,
    useEffect,
    useMemo,
} from "react";
import { useQuery, gql, useLazyQuery } from "@apollo/client";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  FileText,
  Layers,
  ArrowRightLeft,
  Activity,
  AlertCircle,
  CheckCircle,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { formatLocalTime, formatRelativeTime, toMillis } from '../utils/time';
import { CURRENT_TOKEN } from '../utils/constants';
import { formatCompactCount } from '../utils/counts';
import { transferStatusView } from '../utils/transferStatus';
import RecentDataExporter, { ExportEntities } from "./RecentDataExporter";
import SearchField from "./SearchField";
import WalletAddressLink from "./WalletAddressLink";
import { usePageActive } from '../hooks/usePageActive';

// GraphQL Queries
const GET_TRANSACTION_COUNTS = gql`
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

const SEARCH_TRANSACTIONS = gql`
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

        # Search deployments by deployer or deploy_id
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

        # Apply each deploy-type filter before its cap. Otherwise newer other
        # deploys can hide every matching contract, ASI transfer or other deploy.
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

const SEARCH_TRANSACTION_COUNTS = gql`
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

const GET_PAGINATED_TRANSACTIONS = gql`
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
            term
            timestamp
            deployment_type
            phlo_cost
            phlo_price
            phlo_limit
            status
            block_number
            errored
            error_message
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

interface TransactionTrackerImprovedProps {
    onTransactionSelect?: (transaction: any) => void;
    embedded?: boolean;
}

type TransactionTab = "all" | "contract" | "other" | "transfers";

const tabFromParam = (value: string | null): TransactionTab => {
    if (value === "transfers") return "transfers";
    if (value === "contract") return "contract";
    if (value === "other") return "other";
    // Older links used ?tab=deployments for the full deploy list.
    return "all";
};

const TransactionTrackerImproved: React.FC<TransactionTrackerImprovedProps> = ({
    onTransactionSelect,
    embedded = false,
}) => {
    const [searchParams, setSearchParams] = useSearchParams();
    const urlQuery = searchParams.get("q") ?? "";
    const active = usePageActive();
    // State
    const [activeTab, setActiveTab] = useState<TransactionTab>(tabFromParam(searchParams.get("tab")));
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(20);
    const [searchQuery, setSearchQuery] = useState(urlQuery);
    // Counts are expensive; wait until typing settles like the list search.
    const [countQuery, setCountQuery] = useState(urlQuery);

    useEffect(() => {
        const tab = tabFromParam(searchParams.get("tab"));
        setActiveTab(previous => previous === tab ? previous : tab);
        setCurrentPage(1);
        setSearchQuery(previous => previous === urlQuery ? previous : urlQuery);
    }, [searchParams, urlQuery]);

    const selectTab = (tab: TransactionTab) => {
        setActiveTab(tab);
        setCurrentPage(1);
        const next = new URLSearchParams(searchParams);
        if (tab === "all") next.delete("tab");
        else next.set("tab", tab);
        // Tabs are a view of the same list: do not add a history entry per tab.
        setSearchParams(next, { replace: true });
    };

    useEffect(() => {
        if (countQuery === urlQuery) return;
        const timer = window.setTimeout(() => setCountQuery(urlQuery), 400);
        return () => window.clearTimeout(timer);
    }, [countQuery, urlQuery]);

    // Fetch total counts
    const { data: countsData, error: countsError, refetch: refetchCounts } = useQuery(GET_TRANSACTION_COUNTS, {
        pollInterval: active ? 300_000 : 0,
    });

    const { data: searchCountsData, loading: searchCountsLoading } = useQuery<{
        deployments_aggregate?: { aggregate?: { count?: number } };
        contract_deployments_aggregate?: { aggregate?: { count?: number } };
        other_deployments_aggregate?: { aggregate?: { count?: number } };
        transfers_aggregate?: { aggregate?: { count?: number } };
    }>(SEARCH_TRANSACTION_COUNTS, {
        variables: { query: `%${countQuery}%` },
        skip: !countQuery,
        fetchPolicy: 'no-cache',
        errorPolicy: 'ignore',
    });
    
    const [
        searchTransactions,
        { data: transactionsSearchData, loading: areTransactionsSearching, error: searchError },
    ] = useLazyQuery(SEARCH_TRANSACTIONS);

    useEffect(() => {
        if (!urlQuery) return;
        const timer = window.setTimeout(() => {
            void searchTransactions({ variables: { query: `%${urlQuery}%` } });
        }, 400);
        return () => window.clearTimeout(timer);
    }, [urlQuery, searchTransactions]);

    const totalDeployments = countsData?.deployments_aggregate?.aggregate?.count || 0;
    const contractDeployments = countsData?.contract_deployments?.aggregate?.count || 0;
    const otherDeployments = countsData?.other_deployments?.aggregate?.count || 0;
    const totalTransfers = countsData?.transfers_aggregate?.aggregate?.count || 0;

    const allSearchDeployments = useMemo(
        () => transactionsSearchData?.deployments ?? [],
        [transactionsSearchData]
    );
    const contractSearchDeployments = useMemo(
        () => transactionsSearchData?.contract_deployments ?? [],
        [transactionsSearchData]
    );
    const otherSearchDeployments = useMemo(
        () => transactionsSearchData?.other_deployments ?? [],
        [transactionsSearchData]
    );
    const searchDeployments = useMemo(
        () => activeTab === "contract"
            ? contractSearchDeployments
            : activeTab === "other"
                ? otherSearchDeployments
                : allSearchDeployments,
        [activeTab, allSearchDeployments, contractSearchDeployments, otherSearchDeployments]
    );

    // The aggregate counts follow the debounced query. Until they match the
    // input, do not present the capped result list as an exact total.
    const searchCountsReady = Boolean(searchQuery) && searchQuery === countQuery && !searchCountsLoading;
    const totalSearchDeployments = searchQuery
        ? searchCountsReady
            ? searchCountsData?.deployments_aggregate?.aggregate?.count ?? allSearchDeployments.length
            : null
        : totalDeployments;
    const totalSearchContract = searchQuery
        ? searchCountsReady
            ? searchCountsData?.contract_deployments_aggregate?.aggregate?.count
                ?? contractSearchDeployments.length
            : null
        : contractDeployments;
    const totalSearchOther = searchQuery
        ? searchCountsReady
            ? searchCountsData?.other_deployments_aggregate?.aggregate?.count
                ?? otherSearchDeployments.length
            : null
        : otherDeployments;
    const totalSearchTransfers = searchQuery
        ? searchCountsReady
            ? searchCountsData?.transfers_aggregate?.aggregate?.count
                ?? transactionsSearchData?.transfers?.length ?? 0
            : null
        : totalTransfers;

    // Calculate pagination
    const deploymentWhere =
        activeTab === "contract"
            ? { deployment_type: { _eq: "smart_contract" } }
            : activeTab === "other"
                ? {
                    _and: [
                        { deployment_type: { _neq: "smart_contract" } },
                        { _not: { transfers: {} } },
                    ],
                }
                : {};
    const deploymentOffset =
        activeTab === "transfers" ? 0 : (currentPage - 1) * itemsPerPage;
    const transferOffset =
        activeTab === "transfers" ? (currentPage - 1) * itemsPerPage : 0;
    const deploymentLimit = activeTab === "transfers" ? 0 : itemsPerPage;
    const transferLimit = activeTab === "transfers" ? itemsPerPage : 0;


    const {
        data: transactionData,
        loading,
        error: transactionsError,
        refetch: refetchTransactions,
    } = useQuery(GET_PAGINATED_TRANSACTIONS, {
        variables: {
            deploymentLimit,
            deploymentOffset,
            deploymentWhere,
            transferLimit,
            transferOffset,
        },
        pollInterval: !embedded && active && !urlQuery && currentPage === 1 ? 30_000 : 0,
    });

    const handleSearchQueryChange = (value: string) => {
        setSearchQuery(value);
        const next = new URLSearchParams(searchParams);
        if (value) next.set("q", value);
        else next.delete("q");
        setSearchParams(next, { replace: true });
    };

    const searchResults = useMemo(() => {

      const results: any[] = [];

      if (activeTab !== "transfers") {
            searchDeployments.forEach((deployment: any) => {
                results.push({
                    ...deployment,
                    type: "deployment",
                    id: deployment.deploy_id,
                    displayTitle: `Deploy by ${deployment.deployer.slice(
                        0,
                        8
                    )}...`,
                    displayTime: deployment.timestamp,
                    isError: deployment.errored,
                });
            });
        }

        // if (activeTab === 'all' || activeTab === 'transfers') {
        if (activeTab === "transfers") {
            transactionsSearchData?.transfers?.forEach((transfer: any) => {
                const status = transferStatusView(transfer.status);
                results.push({
                    ...transfer,
                    type: "transfer",
                    id: transfer.id,
                    displayTitle: `Transfer ${transfer.amount_asi} ${CURRENT_TOKEN}`,
                    displayTime: transfer.created_at,
                    isError: status.tone === 'error',
                    isNeutral: status.tone === 'neutral',
                    statusLabel: status.label,
                });
            });
        }

      return results.sort((a, b) => {
            const timeA = toMillis(a.displayTime);
            const timeB = toMillis(b.displayTime);
            return timeB - timeA;
      });
    }, [transactionsSearchData, activeTab, searchDeployments])

    const transactions = useMemo(() => {

        if (searchQuery) {
          return searchResults;
        }

        if (!transactionData){
          return []
        }

        const results: any[] = [];

        // if (activeTab === 'all' || activeTab === 'deployments') {
        if (activeTab !== "transfers") {
            transactionData.deployments?.forEach((deployment: any) => {
                results.push({
                    ...deployment,
                    type: "deployment",
                    id: deployment.deploy_id,
                    displayTitle: `Deploy by ${deployment.deployer.slice(
                        0,
                        8
                    )}...`,
                    displayTime: deployment.timestamp,
                    isError: deployment.errored,
                });
            });
        }

        // if (activeTab === 'all' || activeTab === 'transfers') {
        if (activeTab === "transfers") {
            transactionData.transfers?.forEach((transfer: any) => {
                const status = transferStatusView(transfer.status);
                results.push({
                    ...transfer,
                    type: "transfer",
                    id: transfer.id,
                    displayTitle: `Transfer ${transfer.amount_asi} ${CURRENT_TOKEN}`,
                    displayTime: transfer.created_at,
                    isError: status.tone === 'error',
                    isNeutral: status.tone === 'neutral',
                    statusLabel: status.label,
                });
            });
        }

        return results.sort((a, b) => {
            const timeA = toMillis(a.displayTime);
            const timeB = toMillis(b.displayTime);
            return timeB - timeA;
        });
    }, [searchQuery, searchResults, transactionData, activeTab]);

    const hasError = Boolean(countsError || transactionsError || (searchQuery && searchError));
    const retryTransactions = () => {
        if (countsError) void refetchCounts();
        if (transactionsError) void refetchTransactions();
        if (searchQuery && searchError) {
            void searchTransactions({ variables: { query: `%${searchQuery}%` } });
        }
    };

    // Calculate pagination info
    const totalItemsForTab =
        activeTab === "contract"
            ? contractDeployments
            : activeTab === "other"
                ? otherDeployments
                : activeTab === "transfers"
                    ? totalTransfers
                    : totalDeployments;

    const totalPages = Math.ceil(totalItemsForTab / itemsPerPage);
    const searchTotal = activeTab === "contract"
        ? totalSearchContract
        : activeTab === "other"
            ? totalSearchOther
            : activeTab === "transfers"
                ? totalSearchTransfers
                : totalSearchDeployments;
    const searchLabel = activeTab === "contract"
        ? "contract deploys"
        : activeTab === "other"
            ? "other deploys"
            : activeTab === "transfers"
                ? "ASI transfers"
                : "deploys";
    // const startIndex = (currentPage - 1) * itemsPerPage + 1;
    // const endIndex = Math.min(currentPage * itemsPerPage, totalItemsForTab);

    // Get heading text based on context
    const getHeading = () => {
        if (activeTab === "contract") {
            return {
                title: "Contract deploys",
                subtitle: "Smart-contract deployments",
                exportEntity: ExportEntities.DEPLOYMENTS
            };
        }
        if (activeTab === "other") {
            return {
                title: "Other deploys",
                subtitle: "Non-contract deploys without transfer events",
                exportEntity: ExportEntities.DEPLOYMENTS
            };
        }
        if (activeTab === "transfers") {
            return {
                title: "ASI transfers",
                subtitle: "Transfer events emitted by deploys",
                exportEntity: ExportEntities.TRANSFERS
            };
        }
        return {
            title: "All deploys",
            subtitle: "Every deploy, including those that move tokens",
            exportEntity: ExportEntities.DEPLOYMENTS
        };
    };

    const heading = getHeading();

    const tabs = [
        {
            tab: "all" as const,
            label: "All deploys",
            count: searchQuery ? totalSearchDeployments : totalDeployments,
            icon: <Layers size={15} aria-hidden="true" />,
        },
        {
            tab: "transfers" as const,
            label: "ASI transfers",
            count: searchQuery ? totalSearchTransfers : totalTransfers,
            icon: <ArrowRightLeft size={15} aria-hidden="true" />,
        },
        {
            tab: "contract" as const,
            label: "Contract deploys",
            count: searchQuery ? totalSearchContract : contractDeployments,
            icon: <FileText size={15} aria-hidden="true" />,
        },
        {
            tab: "other" as const,
            label: "Other deploys",
            count: searchQuery ? totalSearchOther : otherDeployments,
            icon: <Activity size={15} aria-hidden="true" />,
        },
    ];

    const handleTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        const order = tabs.map(({ tab }) => tab);
        const current = order.indexOf(activeTab);
        let next: number | null = null;
        if (event.key === "ArrowRight") next = (current + 1) % order.length;
        else if (event.key === "ArrowLeft") next = (current - 1 + order.length) % order.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = order.length - 1;
        if (next === null) return;
        event.preventDefault();
        const tab = order[next];
        selectTab(tab);
        document.getElementById(`transaction-list-tab-${tab}`)?.focus();
    };

    return (
        <div className={embedded ? "" : "asi-card"}>
            {/* Header */}
            <div style={{ marginBottom: "2rem" }}>
                <div className="section-header transactions-tracker">
                    <div className="header-content-wrapper">
                        <h1 style={{ margin: "0 0 0.5rem 0" }}>{heading.title}</h1>
                    </div>
                </div>
                <p
                    style={{
                        margin: 0,
                        color: "#9ca3af",
                    }}
                >
                    {heading.subtitle}
                </p>
            </div>

            {/* Tab Navigation */}
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "1rem",
                    borderBottom: "1px solid rgba(255, 255, 255, 0.1)",
                    marginBottom: "2rem",
                    flexWrap: "wrap",
                }}
            >
                <div
                    role="tablist"
                    aria-label="Transaction list tabs"
                    onKeyDown={handleTabKeyDown}
                    style={{ display: "flex", gap: "0.35rem" }}
                >
                    {tabs.map(({ tab, label, count, icon }) => (
                        <button
                            className="text-1"
                            id={`transaction-list-tab-${tab}`}
                            key={tab}
                            type="button"
                            role="tab"
                            aria-selected={activeTab === tab}
                            aria-controls="transaction-list-panel"
                            tabIndex={activeTab === tab ? 0 : -1}
                            title={count == null ? undefined : `${label}: ${count.toLocaleString("en-US")}`}
                            onClick={() => selectTab(tab)}
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "0.4rem",
                                padding: "0.75rem 1rem",
                                background: "none",
                                border: "none",
                                borderBottom:
                                    activeTab === tab
                                        ? "2px solid #10b981"
                                        : "2px solid transparent",
                                color: activeTab === tab ? "#10b981" : "#9ca3af",
                                cursor: "pointer",
                                textTransform: "capitalize",
                                fontWeight: activeTab === tab ? "600" : "400",
                            }}
                        >
                            {icon}
                            {`${label} (${count == null ? '…' : formatCompactCount(count)})`}
                        </button>
                    ))}
                </div>
            </div>

            {/* Search Bar */}
            <div
                role="tabpanel"
                id="transaction-list-panel"
                aria-labelledby={`transaction-list-tab-${activeTab}`}
            >
            <div style={{ marginBottom: "2rem" }}>
                <SearchField
                    placeholder="Search by ID, address, or block hash..."
                    aria-label="Search transactions by ID, address, or block hash"
                    value={searchQuery}
                    onChange={(e) => handleSearchQueryChange(e.target.value)}
                />
            </div>

            {hasError && (
                <div
                    className={`data-state ${transactions.length ? 'data-state--warning' : 'data-state--error'}`}
                    role={transactions.length ? 'status' : 'alert'}
                >
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>
                        {transactions.length
                            ? 'Some transactions could not be refreshed.'
                            : 'Transactions could not be loaded.'}
                    </span>
                    <button
                        type="button"
                        className="btn btn-secondary data-state__retry"
                        onClick={retryTransactions}
                    >
                        <RefreshCw size={14} aria-hidden="true" /> Retry
                    </button>
                </div>
            )}

            {/* Transaction List */}
            <div style={{ marginBottom: "2rem" }}>
                {loading || areTransactionsSearching ? (
                    <div style={{ textAlign: "center", padding: "2rem" }}>
                        <RefreshCw size={24} className="spinning" />
                        <p>Loading transactions...</p>
                    </div>
                ) : transactions.length === 0 ? (
                    hasError ? null : (
                    <div style={{ textAlign: "center", padding: "3rem" }}>
                        <Activity
                            size={48}
                            style={{ color: "#6b7280", marginBottom: "1rem" }}
                        />
                        <h4>No transactions found</h4>
                        <p style={{ color: "#9ca3af" }}>
                            {areTransactionsSearching
                                ? "Try adjusting your search criteria"
                                : "Transactions will appear here as they occur"}
                        </p>
                    </div>
                    )
                ) : (
                    <div>
                        {transactions.map((tx, index) => (
                            <motion.div
                                key={`${tx.type}-${tx.id}`}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: index * 0.02 }}
                                className="asi-card glass"
                                style={{
                                    marginBottom: "1rem",
                                    padding: "1rem",
                                    cursor: "pointer",
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "1rem",
                                }}
                                onClick={() => onTransactionSelect?.(tx)}
                            >
                                {/* Type Badge */}
                                <h5
                                    style={{
                                        padding: "0.25rem 0.5rem",
                                        borderRadius: "4px",
                                        backgroundColor:
                                            tx.type === "deployment"
                                                ? "rgba(245, 158, 11, 0.2)"
                                                : "rgba(59, 130, 246, 0.2)",
                                        color:
                                            tx.type === "deployment"
                                                ? "#f59e0b"
                                                : "#3b82f6",
                                        fontWeight: "600",
                                    }}
                                >
                                    {tx.type === "deployment"
                                        ? "DEPLOY"
                                        : "TRANSFER"}
                                </h5>

                                {/* Transaction Info */}
                                <div style={{ flex: 1 }}>
                                    <h5
                                        style={{
                                            fontWeight: "500",
                                            marginBottom: "0.25rem",
                                        }}
                                    >
                                        {tx.displayTitle}
                                    </h5>
                                    <div
                                        style={{
                                            fontSize: "0.875rem",
                                            color: "#9ca3af",
                                        }}
                                    >
                                        Block #{tx.block_number} •{" "}
                                        <span title={formatLocalTime(tx.displayTime)}>
                                            {String(tx.block_number) === "0"
                                                ? "Genesis"
                                                : formatRelativeTime(tx.displayTime)}
                                        </span>
                                    </div>
                                    <div
                                        className="transaction-address"
                                        onClick={(event) => event.stopPropagation()}
                                    >
                                        {tx.type === "deployment" ? (
                                            tx.deployer_address ? (
                                                <>
                                                    Deployer{" "}
                                                    <WalletAddressLink address={tx.deployer_address} short />
                                                </>
                                            ) : null
                                        ) : (
                                            <>
                                                <WalletAddressLink address={tx.from_address} short />
                                                <span aria-hidden="true">→</span>
                                                <WalletAddressLink address={tx.to_address} short />
                                            </>
                                        )}
                                    </div>
                                </div>

                                {/* Status: unverified rows stay blank; confirmed rows keep their status icon. */}
                                <div>
                                    {tx.status !== "unverified" && (
                                        <span
                                            role="img"
                                            title={tx.type === "transfer" ? tx.statusLabel : tx.isError ? "Failed" : "Success"}
                                            aria-label={`Status: ${tx.type === "transfer" ? tx.statusLabel : tx.isError ? "Failed" : "Success"}`}
                                        >
                                            {tx.isError ? (
                                                <XCircle
                                                    size={20}
                                                    style={{ color: "#ef4444" }}
                                                    aria-hidden="true"
                                                />
                                            ) : tx.isNeutral ? (
                                                <AlertCircle
                                                    size={20}
                                                    style={{ color: "#9ca3af" }}
                                                    aria-hidden="true"
                                                />
                                            ) : (
                                                <CheckCircle
                                                    size={20}
                                                    style={{ color: "#10b981" }}
                                                    aria-hidden="true"
                                                />
                                            )}
                                        </span>
                                    )}
                                </div>
                            </motion.div>
                        ))}
                    </div>
                )}
            </div>

            {/* Pagination Controls */}
            <div className="pagination-controls">
                {(totalPages > 1 && !searchQuery) && (
                    <div
                        style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "1rem",
                            borderTop: "1px solid rgba(255, 255, 255, 0.1)",
                        }}
                    >
                        {/* <div style={{ color: "#9ca3af", fontSize: "0.875rem" }}>
                            Showing {startIndex}-
                            {Math.min(endIndex, transactions.length)} of{" "}
                            {totalItemsForTab} items
                        </div> */}

                        <div
                            style={{
                                display: "flex",
                                gap: "0.5rem",
                                alignItems: "center",
                            }}
                        >
                            <button
                                aria-label="Previous page"
                                onClick={() =>
                                    setCurrentPage(Math.max(1, currentPage - 1))
                                }
                                disabled={currentPage === 1}
                                style={{
                                    padding: "0.5rem",
                                    borderRadius: "4px",
                                    border: "1px solid rgba(255, 255, 255, 0.2)",
                                    backgroundColor: "transparent",
                                    color:
                                        currentPage === 1 ? "#4b5563" : "#fff",
                                    cursor:
                                        currentPage === 1
                                            ? "not-allowed"
                                            : "pointer",
                                }}
                            >
                                <ChevronLeft size={16} />
                            </button>

                            <span style={{ padding: "0 1rem", whiteSpace: "nowrap" }}>
                                Page {currentPage} of {totalPages.toLocaleString("en-US")}
                            </span>

                            <button
                                aria-label="Next page"
                                onClick={() =>
                                    setCurrentPage(
                                        Math.min(totalPages, currentPage + 1)
                                    )
                                }
                                disabled={currentPage === totalPages}
                                style={{
                                    padding: "0.5rem",
                                    borderRadius: "4px",
                                    border: "1px solid rgba(255, 255, 255, 0.2)",
                                    backgroundColor: "transparent",
                                    color:
                                        currentPage === totalPages
                                            ? "#4b5563"
                                            : "#fff",
                                    cursor:
                                        currentPage === totalPages
                                            ? "not-allowed"
                                            : "pointer",
                                }}
                            >
                                <ChevronRight size={16} />
                            </button>

                            <select
                                value={itemsPerPage}
                                onChange={(e) => {
                                    setItemsPerPage(Number(e.target.value));
                                    setCurrentPage(1);
                                }}
                                style={{
                                    marginLeft: "1rem",
                                    padding: "0.5rem",
                                    borderRadius: "4px",
                                    border: "1px solid rgba(255, 255, 255, 0.2)",
                                    backgroundColor:
                                        "rgba(255, 255, 255, 0.05)",
                                    color: "#fff",
                                }}
                            >
                                <option value="10">10 per page</option>
                                <option value="20">20 per page</option>
                                <option value="50">50 per page</option>
                                <option value="100">100 per page</option>
                            </select>
                        </div>
                    </div>
                )}
            </div>
            {!loading && !areTransactionsSearching && transactions.length > 0 && (
                <div className="table-footer">
                    <span className="text-muted">
                        {searchQuery
                            ? searchTotal === null
                                ? 'Loading search totals…'
                                : `${transactions.length < searchTotal
                                    ? `Showing ${transactions.length.toLocaleString("en-US")} of ${searchTotal.toLocaleString("en-US")}`
                                    : searchTotal.toLocaleString("en-US")} matching ${searchLabel}`
                            : `Showing ${((currentPage - 1) * itemsPerPage + 1).toLocaleString("en-US")}-${((currentPage - 1) * itemsPerPage + transactions.length).toLocaleString("en-US")} of ${totalItemsForTab.toLocaleString("en-US")}`}
                    </span>
                    <RecentDataExporter entityToExport={heading.exportEntity} />
                </div>
            )}
            </div>
        </div>
    );
};

export default TransactionTrackerImproved;
