import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { AuthUser } from "@/types";
import { connectDB } from "@/lib/db";
import { LoginAttemptModel } from "@/models";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/jwt";

export {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
};

/**
 * Resolves the authenticated user strictly from the HttpOnly signed JWT cookie.
 * No session tokens are ever exposed to client-side JS or stored in browser storage.
 */
export async function getSessionUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const cookieToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!cookieToken) return null;
  return verifySessionToken(cookieToken);
}

function isHttpsRequest(request?: NextRequest): boolean {
  if (request) {
    const proto = request.headers.get("x-forwarded-proto");
    if (proto) {
      return proto.split(",")[0].trim().toLowerCase() === "https";
    }
    const origin =
      request.headers.get("origin") || request.headers.get("referer") || "";
    if (origin.startsWith("https://")) {
      return true;
    }
    if (
      origin.startsWith("http://localhost") ||
      origin.startsWith("http://127.0.0.1")
    ) {
      return false;
    }
    if (request.url.startsWith("https://")) {
      return true;
    }
  }
  return false;
}

export function attachSessionCookie(
  res: NextResponse,
  token: string,
  request?: NextRequest
): void {
  const isHttps = isHttpsRequest(request);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(
  res: NextResponse,
  request?: NextRequest
): void {
  const isHttps = isHttpsRequest(request);
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 0,
  });
}

export async function requireAuth(): Promise<
  { user: AuthUser; error: null } | { user: null; error: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Session expired or not signed in. Please sign in again." },
        { status: 401 }
      ),
    };
  }
  return { user, error: null };
}

// Persistent MongoDB login brute-force rate limiter (TTL-indexed)
const MAX_LOGIN_ATTEMPTS = 7;
const WINDOW_MS = 15 * 60 * 1000;

export async function checkLoginRateLimit(key: string): Promise<{
  allowed: boolean;
  retryAfterSeconds?: number;
}> {
  try {
    await connectDB();
    const existing = await LoginAttemptModel.findOne({ key }).lean();
    if (!existing) return { allowed: true };
    const now = Date.now();
    const expiresMs = new Date(existing.expiresAt).getTime();
    if (now > expiresMs) return { allowed: true };
    if (existing.count >= MAX_LOGIN_ATTEMPTS) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((expiresMs - now) / 1000)),
      };
    }
    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}

export async function recordFailedLogin(key: string): Promise<void> {
  try {
    await connectDB();
    const now = new Date();
    const existing = await LoginAttemptModel.findOne({ key }).lean();
    if (!existing || now.getTime() > new Date(existing.expiresAt).getTime()) {
      await LoginAttemptModel.findOneAndUpdate(
        { key },
        { $set: { count: 1, expiresAt: new Date(now.getTime() + WINDOW_MS) } },
        { upsert: true }
      );
    } else {
      await LoginAttemptModel.updateOne({ key }, { $inc: { count: 1 } });
    }
  } catch {
    // non-fatal
  }
}

export async function resetLoginAttempts(key: string): Promise<void> {
  try {
    await connectDB();
    await LoginAttemptModel.deleteOne({ key });
  } catch {
    // non-fatal
  }
}
