export async function GET(request) {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return Response.json({ message: 'Sign in to access branches.' }, { status: 401 });
  }

  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (!apiBaseUrl) {
    return Response.json(
      { message: 'NEXT_PUBLIC_API_URL is not configured.' },
      { status: 500 },
    );
  }

  const upstreamUrl = new URL(`${apiBaseUrl}/api/bank-profile/branch`);
  upstreamUrl.search = new URL(request.url).search;

  const headers = new Headers({
    Accept: request.headers.get('accept') || 'application/json',
    Authorization: authorization,
  });
  const bankCode = request.headers.get('x-bank-code');
  if (bankCode) headers.set('X-Bank-Code', bankCode);

  let upstream;
  try {
    upstream = await fetch(upstreamUrl, {
      method: 'GET',
      headers,
      cache: 'no-store',
    });
  } catch {
    return Response.json(
      { message: 'Unable to connect to the bank branch service.' },
      { status: 502 },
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
    headers: responseHeaders,
  });
}

export async function POST(request) {
  const branch = await request.json().catch(() => null);

  if (!branch || typeof branch !== 'object' || Array.isArray(branch)) {
    return Response.json({ success: false, message: 'A branch payload is required.' }, { status: 400 });
  }

  console.log('[dummy bank branch route] received payload:', branch);

  return Response.json({
    success: true,
    message: 'Bank branch created successfully.',
    data: { ...branch, id: `BRANCH-${Date.now()}` },
  }, { status: 201 });
}