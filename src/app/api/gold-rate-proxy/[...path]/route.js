function getAllowedUpstreamPath(method, path) {
  const isListPath = path.length === 1 && path[0] === "gold-rates";
  const isDetailPath = path.length === 2 && path[0] === "gold-rates";
  if (!isListPath && !(method === "GET" && isDetailPath)) return null;
  return path.map((segment) => encodeURIComponent(segment)).join("/");
}

async function proxyGoldRateRequest(request, context, method) {
  const { path } = await context.params;
  const upstreamPath = getAllowedUpstreamPath(method, path);
  if (!upstreamPath) {
    return Response.json({ message: "This gold rate API route is not supported." }, { status: 404 });
  }

  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return Response.json({ message: "Sign in to access gold rates." }, { status: 401 });
  }

  const configuredUrl = process.env.NEXT_PUBLIC_API_URL?.trim()
    .replace(/\/+$/, "")
    .replace(/\/api(?:\/v\d+)?$/i, "");
  if (!configuredUrl) {
    return Response.json({ message: "NEXT_PUBLIC_API_URL is not configured." }, { status: 500 });
  }

  const upstreamUrl = new URL(`${configuredUrl}/api/${upstreamPath}`);
  upstreamUrl.search = new URL(request.url).search;
  const headers = new Headers({
    Accept: request.headers.get("accept") || "application/json",
    Authorization: authorization,
  });
  const bankCode = request.headers.get("x-bank-code");
  if (bankCode) headers.set("X-Bank-Code", bankCode);
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("Content-Type", contentType);

  const options = { method, headers, cache: "no-store" };
  if (method === "POST") options.body = await request.text();

  let upstream;
  try {
    upstream = await fetch(upstreamUrl, options);
  } catch {
    return Response.json({ message: "Unable to connect to the gold rate service." }, { status: 502 });
  }

  if (upstream.status === 204 || upstream.status === 304) {
    return new Response(null, { status: upstream.status });
  }

  const responseHeaders = new Headers({ "Cache-Control": "no-store" });
  const responseContentType = upstream.headers.get("content-type");
  if (responseContentType) responseHeaders.set("Content-Type", responseContentType);

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export async function GET(request, context) {
  return proxyGoldRateRequest(request, context, "GET");
}

export async function POST(request, context) {
  return proxyGoldRateRequest(request, context, "POST");
}
