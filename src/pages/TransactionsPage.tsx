import React from 'react';
import { useFromNav } from '../hooks/useFromNav';
import TransactionTrackerImproved from '../components/TransactionTrackerImproved';

const TransactionsPage: React.FC = () => {
  const { go } = useFromNav();

  const handleTransactionSelect = (transaction: any) => {
    // Navigate to the transaction detail page
    go(`/transaction/${transaction.deploy_id}`);
  };

  return (
    <div>
      <TransactionTrackerImproved 
        onTransactionSelect={handleTransactionSelect}
        embedded={false}
      />
    </div>
  );
};

export default TransactionsPage;