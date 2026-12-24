import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import AppShell from '../../components/AppShell';
import './deposit-loan.css';

export default function DepositLoanPage() {
  return (
    <AppShell title="Deposit Loan Customers">
      <main className="deposit-loan-page dl-register">
        <header className="dl-list-heading">
          <h1>Deposit Loan Customers</h1>
          <Link className="dl-button dl-primary dl-add-button" href="/deposit_loan/apply.jsx">
            <Plus size={17} aria-hidden="true" /> Apply Loan Deposit Customer
          </Link>
        </header>

        <section className="dl-list-panel" aria-label="Deposit loan customers">
          <div className="dl-list-toolbar">
            <label className="dl-search">
              <Search size={16} aria-hidden="true" />
              <input type="search" placeholder="Search customer or account" aria-label="Search deposit loan customers" />
            </label>
          </div>
          <div className="dl-list-overflow">
            <table className="dl-list-table">
              <thead>
                <tr>
                  <th>Customer No.</th>
                  <th>Customer Name</th>
                  <th>Account No.</th>
                  <th>Branch</th>
                  <th>Loan Amount</th>
                  <th>Effective Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody />
            </table>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
