export async function proxyLoanProductRequest(request, method, productId) {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL?.trim()
    || process.env.NEXT_PUBLIC_LOAN_PRODUCTS_API_URL?.trim();
  const apiBaseUrl = configuredUrl?.trim()
    .replace(/\/+$/, '')
    .replace(/\/api(?:\/v\d+)?$/i, '');
  if (!apiBaseUrl) {
    return Response.json({ message: 'NEXT_PUBLIC_API_URL is not configured.' }, { status: 500 });
  }

  const productPath = productId ? `/${encodeURIComponent(productId)}` : '';
  const url = new URL(`${apiBaseUrl}/api/loan-products${productPath}`);
  if (method === 'GET') url.search = new URL(request.url).search;

  const headers = new Headers({
    Accept: request.headers.get('accept') || 'application/json',
  });
  const cookie = request.headers.get('cookie');
  if (cookie) headers.set('Cookie', cookie);
  const csrfToken = request.headers.get('x-xsrf-token');
  if (csrfToken) headers.set('X-XSRF-TOKEN', csrfToken);
  const bankCode = request.headers.get('x-bank-code');
  if (bankCode) headers.set('X-Bank-Code', bankCode);
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('Content-Type', contentType);

  const options = { method, headers, cache: 'no-store' };
  if (method !== 'GET') options.body = await request.text();

  let upstream;
  try {
    upstream = await fetch(url, options);
  } catch {
    return Response.json(
      { message: 'Unable to connect to the loan products service.' },
      { status: 502 },
    );
  }

  if (upstream.status === 204 || upstream.status === 304) {
    return new Response(null, { status: upstream.status });
  }

  const responseHeaders = new Headers({ 'Cache-Control': 'no-store' });
  const upstreamContentType = upstream.headers.get('content-type');
  if (upstreamContentType) responseHeaders.set('Content-Type', upstreamContentType);

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}
