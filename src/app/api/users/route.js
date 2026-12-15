import path from 'node:path';
import nextEnv from '@next/env';

function getUsersApiUrl(request, create = false) {
  nextEnv.loadEnvConfig(path.join(process.cwd(), 'src'), undefined, undefined, true);
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;

  if (!apiBaseUrl) {
    throw new Error('NEXT_PUBLIC_API_URL is not configured.');
  }

  const baseUrl = apiBaseUrl.replace(/\/+$/, '');
  const query = new URL(request.url).search;
  if (create) return `${baseUrl}/api/users${query}`;

  const versionedBaseUrl = /\/api\/v\d+$/i.test(baseUrl) ? baseUrl : `${baseUrl}/api/v1`;
  return `${versionedBaseUrl}/administration/users${query}`;
}

async function proxyUsersRequest(request, method) {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return Response.json({ message: 'Sign in to access users.' }, { status: 401 });
  }

  let url;
  try {
    url = getUsersApiUrl(request, method === 'POST');
  } catch (error) {
    return Response.json({ message: error.message }, { status: 500 });
  }

  let body;
  if (method === 'POST') body = await request.text();
  const bankCode = request.headers.get('x-bank-code');

  let upstream;
  try {
    upstream = await fetch(url, {
      method,
      headers: {
        Authorization: authorization,
        Accept: 'application/json',
        ...(bankCode ? { 'X-Bank-Code': bankCode } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body } : {}),
      cache: 'no-store',
    });
  } catch {
    return Response.json({ message: 'Unable to connect to the user service.' }, { status: 502 });
  }

  if (upstream.status === 204) return new Response(null, { status: 204 });

  let result;
  try {
    result = await upstream.json();
  } catch {
    return Response.json(
      { message: 'The user service returned an unreadable response.' },
      { status: upstream.ok ? 502 : upstream.status },
    );
  }

  return Response.json(result, { status: upstream.status });
}

export async function GET(request) {
  return proxyUsersRequest(request, 'GET');
}

export async function POST(request) {
  return proxyUsersRequest(request, 'POST');
}
