import { forwardAuthRequest } from "../../../../lib/authServer";

export function POST(request) {
  return forwardAuthRequest(
    request,
    "/api/auth/refresh-token",
    true,
  );
}
