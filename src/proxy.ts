import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/jwt";

const PUBLIC_API_PATHS = ["/api/auth/login", "/api/auth/logout"];
const MUTATION_METHODS = new Set(["POST", "PUT", "DELETE", "PATCH"]);

function isSameOriginMutation(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const requestHost = (
      request.headers.get("x-forwarded-host") ||
      request.headers.get("host") ||
      request.nextUrl.host
    )
      .split(",")[0]
      .trim()
      .toLowerCase();
    return Boolean(requestHost) && originHost === requestHost;
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/images") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml"
  ) {
    return NextResponse.next();
  }

  // Protect all /api/** routes strictly via HttpOnly session cookie + Same-Origin CSRF guard
  if (pathname.startsWith("/api/")) {
    if (MUTATION_METHODS.has(request.method) && !isSameOriginMutation(request)) {
      return NextResponse.json(
        { error: "Cross-origin request blocked." },
        { status: 403 }
      );
    }

    if (PUBLIC_API_PATHS.some((p) => pathname.startsWith(p))) {
      const res = NextResponse.next();
      res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
      return res;
    }

    const cookieToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    const user = cookieToken ? await verifySessionToken(cookieToken) : null;

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized. Please sign in to continue." },
        {
          status: 401,
          headers: { "Cache-Control": "no-store, no-cache, must-revalidate, private" },
        }
      );
    }

    const res = NextResponse.next();
    res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    return res;
  }

  const cookieToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = cookieToken ? await verifySessionToken(cookieToken) : null;

  // Redirect already-authenticated users away from /login to workspace selector
  if (pathname === "/login") {
    if (user) {
      const selectUrl = request.nextUrl.clone();
      selectUrl.pathname = "/select";
      selectUrl.search = "";
      return NextResponse.redirect(selectUrl);
    }
    return NextResponse.next();
  }

  // Redirect unauthenticated users on any app page directly to /login
  if (!user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|images|favicon.ico|robots.txt|sitemap.xml).*)",
  ],
};
