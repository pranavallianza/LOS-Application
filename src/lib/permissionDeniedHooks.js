import apiClient from '../services/apiClient';
import { notifyPermissionDenied } from './permissions';

// When the backend refuses an action (create, update, delete, approve...) with 403, show the
// permission popup, whichever page or service sent it. Reads (GET) are left to the page,
// which already shows its own message for data it cannot load.

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
let installed = false;

function isAction(method) {
  return !READ_METHODS.has(String(method || 'GET').toUpperCase());
}

export function installPermissionDeniedHooks() {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  apiClient.interceptors.response.use(undefined, (error) => {
    if (error?.response?.status === 403 && isAction(error.config?.method)) {
      notifyPermissionDenied();
    }
    return Promise.reject(error);
  });

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await nativeFetch(input, init);
    if (response.status === 403) {
      const method = init?.method || (input instanceof Request ? input.method : 'GET');
      if (isAction(method)) notifyPermissionDenied();
    }
    return response;
  };
}
