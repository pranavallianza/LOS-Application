'use client';

import { useMemo } from 'react';
import { useRouter as useNextRouter } from 'next/navigation';
import { canOpenHref, notifyPermissionDenied } from './permissions';

/**
 * next/navigation's useRouter, except push/replace to a page the signed-in role cannot open
 * show the "You don't have permission" popup and stay on the current page.
 */
export function useRouter() {
  const router = useNextRouter();
  return useMemo(() => {
    const guard = (navigate) => (href, options) => {
      if (!canOpenHref(href)) {
        notifyPermissionDenied();
        return undefined;
      }
      return navigate(href, options);
    };
    const push = guard((href, options) => router.push(href, options));
    const replace = guard((href, options) => router.replace(href, options));
    return new Proxy(router, {
      get(target, property, receiver) {
        if (property === 'push') return push;
        if (property === 'replace') return replace;
        return Reflect.get(target, property, receiver);
      },
    });
  }, [router]);
}
