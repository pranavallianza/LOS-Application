import { forwardCsrfRequest } from "../../../../lib/authServer";

export function GET(request) {
  return forwardCsrfRequest(request);
}