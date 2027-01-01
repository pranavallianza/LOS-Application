'use client';

import { useParams } from 'next/navigation';
import DepositLoanApplicationDetails from '../../../../components/DepositLoanApplicationDetails';
import '../../../../components/deposit-loan-view.css';

export default function ViewDepositLoanApplicationPage() {
  const params = useParams();
  const id = typeof params.id === 'string' ? params.id : '';

  return <DepositLoanApplicationDetails id={id} />;
}
