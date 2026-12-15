function getAllowedUpstreamPath(path) {
  const isBanksList = path.length === 2
    && path[0] === "setup"
    && path[1] === "banks";
  const isBankProfilePath = path.length === 4
    && path[0] === "setup"
    && path[1] === "banks"
    && path[2] === "code";
  const isOrganizationPath = path.length === 2 && path[0] === "organizations";

  if (!isBanksList && !isBankProfilePath && !isOrganizationPath) return null;
  return path.map((segment) => encodeURIComponent(segment)).join("/");
}

async function proxyBankProfileRequest(request, context) {
  const { path } = await context.params;
  const upstreamPath = getAllowedUpstreamPath(path);
  if (!upstreamPath) {
    return Response.json({ message: "This bank profile API route is not supported." }, { status: 404 });
  }

  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return Response.json({ message: "Sign in to access the bank profile." }, { status: 401 });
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

  let upstream;
  try {
    upstream = await fetch(upstreamUrl, { headers, cache: "no-store" });
  } catch {
    return Response.json({ message: "Unable to connect to the bank profile service." }, { status: 502 });
  }

  if (upstream.status === 204 || upstream.status === 304) {
    return new Response(null, { status: upstream.status });
  }

  const responseHeaders = new Headers({ "Cache-Control": "no-store" });
  const contentType = upstream.headers.get("content-type");
  if (contentType) responseHeaders.set("Content-Type", contentType);

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export async function GET(request, context) {
  return proxyBankProfileRequest(request, context);
}
