export async function GET(request, { params }) {
  const { id } = await params;
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return Response.json({ message: 'Sign in to access users.' }, { status: 401 });
  }

  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (!apiBaseUrl) {
    return Response.json(
      { message: 'NEXT_PUBLIC_API_URL is not configured.' },
      { status: 500 },
    );
  }

  const upstreamUrl = new URL(
    `${apiBaseUrl}/api/users/${encodeURIComponent(id)}`,
  );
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
      { message: 'Unable to connect to the user service.' },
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
