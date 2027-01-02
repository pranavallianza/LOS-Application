function isAllowedPath(method, path) {
  const [resource, , action] = path;

  if (method === "GET") {
    // GET /rules, and GET /rules/options for the parameter, operator and decision choices.
    return resource === "rules"
      && (path.length === 1 || (path.length === 2 && path[1] === "options"));
  }
  if (method === "POST") {
    return resource === "rules" && path.length === 1;
  }
  if (method === "PUT") {
    return resource === "rules" && path.length === 2;
  }
  if (method === "PATCH") {
    return resource === "rules" && path.length === 3 && action === "status";
  }
  if (method === "DELETE") {
    return resource === "rules" && path.length === 2;
  }
  return false;
}

function getUpstreamUrl(request, path) {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL?.trim()
    || process.env.NEXT_PUBLIC_LOAN_PRODUCTS_API_URL?.trim();
  const apiBaseUrl = configuredUrl
    ?.replace(/\/+$/, "")
    .replace(/\/api(?:\/v\d+)?$/i, "");
  if (!apiBaseUrl) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

  const encodedPath = path.map((segment) => encodeURIComponent(segment)).join("/");
  const url = new URL(`${apiBaseUrl}/api/${encodedPath}`);
  url.search = new URL(request.url).search;
  return url;
}

async function proxyRuleRequest(request, context, method) {
  const { path } = await context.params;
  if (!isAllowedPath(method, path)) {
    return Response.json({ message: "This rule API route is not supported." }, { status: 404 });
  }

  let upstreamUrl;
  try {
    upstreamUrl = getUpstreamUrl(request, path);
  } catch (error) {
    return Response.json({ message: error.message }, { status: 500 });
  }

  const headers = new Headers({ Accept: request.headers.get("accept") || "application/json" });
  for (const name of ["cookie", "x-xsrf-token", "content-type", "x-bank-code"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const options = { method, headers, cache: "no-store" };
  if (["POST", "PUT", "PATCH"].includes(method)) {
    options.body = await request.text();
  }

  let upstream;
  try {
    upstream = await fetch(upstreamUrl, options);
  } catch {
    return Response.json({ message: "Unable to connect to the rule service." }, { status: 502 });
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
  return proxyRuleRequest(request, context, "GET");
}

export async function POST(request, context) {
  return proxyRuleRequest(request, context, "POST");
}

export async function PUT(request, context) {
  return proxyRuleRequest(request, context, "PUT");
}

export async function PATCH(request, context) {
  return proxyRuleRequest(request, context, "PATCH");
}

export async function DELETE(request, context) {
  return proxyRuleRequest(request, context, "DELETE");
}