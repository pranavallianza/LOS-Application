import { NextResponse } from "next/server";
import { AUTH_SESSION_COOKIE, readSessionClaims } from "./lib/authServer";
import { canAccessRoute, toAccess } from "./lib/permissions";

const publicRoutes = ["/", "/login", "/forgot_password"];

export function proxy(request) {
  const { pathname, search } = request.nextUrl;
  const isPublicRoute = publicRoutes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );

  const sessionClaims = readSessionClaims(
    request.cookies.get(AUTH_SESSION_COOKIE)?.value,
  );

  // Keep authenticated users out of the login screen (e.g. via Back or direct URL).
  if ((pathname === "/" || pathname === "/login") && sessionClaims) {
    const dashboardResponse = NextResponse.redirect(
      new URL("/dashboard", request.url),
    );
    dashboardResponse.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    dashboardResponse.headers.set("Pragma", "no-cache");
    dashboardResponse.headers.set("Expires", "0");
    return dashboardResponse;
  }

  const claims = isPublicRoute ? null : sessionClaims;

  // Signed in, but the role's permissions (JWT "role"/"permissions" claims) don't cover this page.
  if (claims && !canAccessRoute(toAccess(claims), pathname, search)) {
    // A typed or bookmarked address: land on the dashboard, which shows the permission popup.
    return NextResponse.redirect(new URL("/dashboard?denied=1", request.url));
  }

  if (isPublicRoute || claims) {
    const response = NextResponse.next();
    if (!isPublicRoute) {
      response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
      response.headers.set("Pragma", "no-cache");
      response.headers.set("Expires", "0");
    }
    return response;
  }
  const loginUrl = new URL("/login", request.url);

  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
