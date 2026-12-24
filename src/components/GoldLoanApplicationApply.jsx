'use client';

import { useRouter } from '../lib/navigation';
import { LoanApplicationFormPage } from './GoldLoanApplication';
import { createGoldLoanApplication } from '../services/gold_loan_application';

export default function GoldLoanApplicationApply() {
  const router = useRouter();

  const createApplication = async (form) => {
    const customerName = [form.firstName, form.middleName, form.lastName]
      .filter(Boolean)
      .join(' ')
      .trim();

    await createGoldLoanApplication({
      product: 'Gold Loan',
      customerId: form.customerId,
      customerName,
      amount: form.sanctionLimit,
      branch: form.branch,
      goldLoanForm: form,
    });
  };

  return (
    <LoanApplicationFormPage
      backLabel="Gold Loan Dashboard"
      onBack={() => router.push('/gold_loan_application')}
      onCreate={createApplication}
    />
  );
}
