'use client';

import { useEffect } from 'react';
import { useRouter } from '../../../lib/navigation';

const SELECTED_CUSTOMER_KEY = 'customer_management:selectedViewId';

export default function ViewCustomerPage() {
  const router = useRouter();

  useEffect(() => {
    const selectedCustomerId = window.sessionStorage.getItem(SELECTED_CUSTOMER_KEY);
    if (selectedCustomerId) {
      router.replace(`/customer_management/customer_onboarding?edit=${encodeURIComponent(selectedCustomerId)}&view=1`);
      return;
    }

    router.replace('/customer_management');
  }, [router]);

  return null;
}
