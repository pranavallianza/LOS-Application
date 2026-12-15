function getAllowedUpstreamPath(method, path) {
  if (path[0] !== "interest-rate-masters") return null;

  const isListPath = path.length === 1;
  const isDetailPath = path.length === 2 && path[1] !== "applicable-rate";
  const isApplicableRatePath = path.length === 2 && path[1] === "applicable-rate";
  const isDecisionPath = path.length === 3 && ["approve", "reject"].includes(path[2]);

  const allowed = method === "GET"
    ? isListPath || isDetailPath || isApplicableRatePath
    : method === "POST"
      ? isListPath || isDecisionPath
      : method === "PUT" || method === "DELETE"
        ? isDetailPath
        : false;

  if (!allowed) return null;
  return path.map((segment) => encodeURIComponent(segment)).join("/");
}

async function proxyInterestRateRequest(request, context, method) {
  const { path } = await context.params;
  const upstreamPath = getAllowedUpstreamPath(method, path);
  if (!upstreamPath) {
    return Response.json({ message: "This interest rate API route is not supported." }, { status: 404 });
  }

  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return Response.json({ message: "Sign in to access interest rates." }, { status: 401 });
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
  if (method === "POST" || method === "PUT") options.body = await request.text();

  let upstream;
  try {
    upstream = await fetch(upstreamUrl, options);
  } catch {
    return Response.json({ message: "Unable to connect to the interest rate service." }, { status: 502 });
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
  return proxyInterestRateRequest(request, context, "GET");
}

export async function POST(request, context) {
  return proxyInterestRateRequest(request, context, "POST");
}

export async function PUT(request, context) {
  return proxyInterestRateRequest(request, context, "PUT");
}

export async function DELETE(request, context) {
  return proxyInterestRateRequest(request, context, "DELETE");
}
