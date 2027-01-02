import path from 'node:path';
import nextEnv from '@next/env';

function getUsersApiUrl(request) {
  nextEnv.loadEnvConfig(process.cwd(), undefined, undefined, true);
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;

  if (!apiBaseUrl) {
    throw new Error('NEXT_PUBLIC_API_URL is not configured.');
  }

  const baseUrl = apiBaseUrl.replace(/\/+$/, '');
  const query = new URL(request.url).search;
  return `${baseUrl}/api/users${query}`;
}

async function proxyUsersRequest(request, method) {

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
        Cookie: request.headers.get('cookie') || '',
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