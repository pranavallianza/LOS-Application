const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '') || '';
const ELIGIBILITY_API_URL = process.env.NEXT_PUBLIC_LOAN_ELIGIBILITY_API_URL?.trim().replace(/\/+$/, '') || '';

function getEligibilityApiRoot() {
  const configuredUrl = ELIGIBILITY_API_URL || API_BASE_URL;
  if (!configuredUrl) throw new Error('The loan eligibility API is not configured.');

  return configuredUrl
    .replace(/\/api\/loan-eligibility(?:\/assess)?$/i, '')
    .replace(/\/api(?:\/v\d+)?$/i, '');
}

function getUpstreamUrl(method, path) {
  const apiRoot = getEligibilityApiRoot();
  if (method === 'POST') {
    const assessmentUrl = ELIGIBILITY_API_URL.match(/\/api\/loan-eligibility\/assess$/i)
      ? ELIGIBILITY_API_URL
      : `${apiRoot}/api/loan-eligibility/assess`;
    return new URL(assessmentUrl);
  }

  return new URL(`${apiRoot}/api/loan-eligibility/${encodeURIComponent(path[0])}`);
}

async function proxyEligibilityRequest(request, context, method) {
  const { path = [] } = await context.params;
  const isAllowedPath = method === 'POST'
    ? path.length === 1 && path[0] === 'assess'
    : method === 'GET' && path.length === 1 && path[0] !== 'assess';

  if (!isAllowedPath) {
    return Response.json({ message: 'This loan eligibility API route is not supported.' }, { status: 404 });
  }

  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return Response.json({ message: 'Sign in to check loan eligibility.' }, { status: 401 });
  }

  let upstreamUrl;
  try {
    upstreamUrl = getUpstreamUrl(method, path);
  } catch (error) {
    return Response.json({ message: error.message }, { status: 500 });
  }

  const headers = new Headers({ Accept: request.headers.get('accept') || 'application/json' });
  for (const name of ['authorization', 'content-type', 'x-bank-code']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const options = { method, headers, cache: 'no-store' };
  if (method === 'POST') options.body = await request.text();

  let upstream;
  try {
    upstream = await fetch(upstreamUrl, options);
  } catch {
    return Response.json(
      { message: 'Unable to connect to the loan eligibility service.' },
      { status: 502 }
    );
  }

  if (upstream.status === 204 || upstream.status === 304) {
    return new Response(null, { status: upstream.status });
  }

  const responseHeaders = new Headers({ 'Cache-Control': 'no-store' });
  const contentType = upstream.headers.get('content-type');
  if (contentType) responseHeaders.set('Content-Type', contentType);

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders
  });
}

export async function GET(request, context) {
  return proxyEligibilityRequest(request, context, 'GET');
}

export async function POST(request, context) {
  return proxyEligibilityRequest(request, context, 'POST');
}
