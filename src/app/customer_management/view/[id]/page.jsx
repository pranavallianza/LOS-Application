'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useRouter } from '../../../../lib/navigation';

export default function ViewCustomerPage() {
  const params = useParams();
  const router = useRouter();
  const id = typeof params.id === 'string' ? params.id : '';

  useEffect(() => {
    if (id) router.replace(`/customer_management/customer_onboarding?edit=${encodeURIComponent(id)}&view=1`);
  }, [id, router]);

  return null;
}
