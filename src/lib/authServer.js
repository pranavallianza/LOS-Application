import { NextResponse } from "next/server";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");
const FORWARDED_REQUEST_HEADERS = [
  "content-type",
  "accept",
  "cookie",
  "x-xsrf-token",
  "x-bank-code",
];

function copySetCookieHeaders(upstream, response) {
  const setCookie =
    typeof upstream.headers.getSetCookie === "function"
      ? upstream.headers.getSetCookie()
      : upstream.headers.get("set-cookie")
        ? [upstream.headers.get("set-cookie")]
        : [];
  setCookie.forEach((cookie) => response.headers.append("set-cookie", cookie));
}

function getForwardHeaders(request) {
  const headers = {};
  FORWARDED_REQUEST_HEADERS.forEach((name) => {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  });
  return headers;
}

export async function forwardAuthRequest(request, path) {
  let payload;
  try {
    const body = await request.text();
    payload = body ? JSON.parse(body) : undefined;
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid authentication request" },
      { status: 400 },
    );
  }

  if (!API_BASE_URL) {
    return NextResponse.json(
      { success: false, message: "NEXT_PUBLIC_API_URL is not configured." },
      { status: 500 },
    );
  }

  let upstream;
  try {
    upstream = await fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: getForwardHeaders(request),
      body: payload === undefined ? undefined : JSON.stringify(payload),
      cache: "no-store",
      credentials: "include",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Unable to reach the authentication service" },
      { status: 502 },
    );
  }

  let result;
  try {
    result = await upstream.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid response from the authentication service" },
      { status: 502 },
    );
  }

  if (!upstream.ok || result?.success === false) {
    return NextResponse.json(result, { status: upstream.status });
  }

  const response = NextResponse.json(result, { status: upstream.status });
  copySetCookieHeaders(upstream, response);
  return response;
}

export async function clearAuthSession(request) {
  let response;
  if (!API_BASE_URL) {
    response = NextResponse.json(
      { success: false, message: "NEXT_PUBLIC_API_URL is not configured." },
      { status: 500 },
    );
  } else {
    let upstream;
    try {
      upstream = await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: "POST",
        headers: getForwardHeaders(request),
        cache: "no-store",
        credentials: "include",
      });
    } catch {
      response = NextResponse.json(
        { success: false, message: "Unable to reach the authentication service" },
        { status: 502 },
      );
    }

    if (upstream) {
      let result;
      try {
        result = await upstream.json();
      } catch {
        result = upstream.ok
          ? { success: true }
          : { success: false, message: "Unable to log out" };
      }
      response = NextResponse.json(result, {
        status: upstream.ok ? 200 : upstream.status,
      });
      copySetCookieHeaders(upstream, response);
    }
  }

  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  response.headers.set("Pragma", "no-cache");
  return response;
}

export async function forwardCsrfRequest(request) {
  if (!API_BASE_URL) {
    return NextResponse.json(
      { success: false, message: "NEXT_PUBLIC_API_URL is not configured." },
      { status: 500 },
    );
  }

  try {
    const upstream = await fetch(`${API_BASE_URL}/api/auth/csrf`, {
      method: "GET",
      headers: getForwardHeaders(request),
      cache: "no-store",
      credentials: "include",
    });
    const response = NextResponse.json(await upstream.json(), { status: upstream.status });
    copySetCookieHeaders(upstream, response);
    return response;
  } catch {
    return NextResponse.json(
      { success: false, message: "Unable to reach the authentication service" },
      { status: 502 },
    );
  }
}