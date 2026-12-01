import type { NextRequest } from "next/server";

export function isStudyRequestSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? "";
  // NextURL normalizes the development server's loopback IP to localhost.
  const isLocalPreviewHost =
    process.env.NODE_ENV === "development" &&
    request.nextUrl.hostname === "localhost" &&
    /^127\.0\.0\.1(?::\d+)?$/.test(host);
  const expectedOrigin = isLocalPreviewHost
    ? `${request.nextUrl.protocol}//${host}`
    : request.nextUrl.origin;
  return origin === expectedOrigin;
}
