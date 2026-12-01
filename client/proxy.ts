import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const COOKIE = "manhwa_session";

/**
 * The route guard checks only that a session cookie exists; it cannot validate it.
 * Real authorization is server-side in FastAPI (every private route checks the session row).
 * Excluded paths: the API rewrite (/backend), Next assets, and the Sakuga scripts.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasCookie = request.cookies.has(COOKIE);

  if (pathname === "/login") {
    if (hasCookie) return NextResponse.redirect(new URL("/", request.url));
    return NextResponse.next();
  }

  if (!hasCookie) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!backend|asura\\.user\\.js|_next/static|_next/image|favicon.ico|sakuga/).*)",
  ],
};
