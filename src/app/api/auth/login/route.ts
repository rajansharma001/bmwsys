import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { ensureSeeded } from "@/lib/seedDb";
import { AuditLogModel, UserModel } from "@/models";
import {
  attachSessionCookie,
  checkLoginRateLimit,
  recordFailedLogin,
  resetLoginAttempts,
  signSessionToken,
} from "@/lib/auth";
import { loginSchema } from "@/lib/validators";

function redirectWithError(
  errorMsg: string,
  email?: string,
  nextPath?: string
): NextResponse {
  const params = new URLSearchParams();
  params.set("error", errorMsg);
  if (email) params.set("email", email);
  if (nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//") && nextPath !== "/login") {
    params.set("next", nextPath);
  }
  return new NextResponse(null, {
    status: 303,
    headers: { Location: `/login?${params.toString()}` },
  });
}

export async function POST(request: NextRequest) {
  const contentType = request.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");

  let rawEmail = "";
  let rawPassword = "";
  let rawNext = "/select";

  try {
    await ensureSeeded();

    if (isJson) {
      const body = await request.json().catch(() => null);
      rawEmail = typeof body?.email === "string" ? body.email.trim() : "";
      rawPassword = typeof body?.password === "string" ? body.password : "";
      rawNext = typeof body?.next === "string" ? body.next : "/select";
    } else {
      const formData = await request.formData();
      rawEmail = String(formData.get("email") ?? "").trim();
      rawPassword = String(formData.get("password") ?? "");
      rawNext = String(formData.get("next") ?? "/select");
    }

    const safeNext =
      rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") && rawNext !== "/login"
        ? rawNext
        : "/select";

    if (!rawEmail) {
      const msg = "Please enter your administrator email address.";
      return isJson
        ? NextResponse.json({ error: msg }, { status: 400 })
        : redirectWithError(msg, "", safeNext);
    }

    if (!rawPassword) {
      const msg = "Please enter your password.";
      return isJson
        ? NextResponse.json({ error: msg }, { status: 400 })
        : redirectWithError(msg, rawEmail, safeNext);
    }

    const parsed = loginSchema.safeParse({ email: rawEmail, password: rawPassword });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "Invalid email or password format.";
      return isJson
        ? NextResponse.json({ error: msg }, { status: 400 })
        : redirectWithError(msg, rawEmail, safeNext);
    }

    const email = parsed.data.email.toLowerCase();
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rateKey = `${ip}:${email}`;
    const ipRateKey = `ip:${ip}`;

    const rate = await checkLoginRateLimit(rateKey);
    const ipRate = await checkLoginRateLimit(ipRateKey);
    if (!rate.allowed || !ipRate.allowed) {
      const retrySec = Math.max(rate.retryAfterSeconds ?? 0, ipRate.retryAfterSeconds ?? 0, 60);
      const msg = `Too many failed login attempts. Try again in ${Math.ceil(
        retrySec / 60
      )} minute(s).`;
      return isJson
        ? NextResponse.json({ error: msg }, { status: 429 })
        : redirectWithError(msg, rawEmail, safeNext);
    }

    const user = await UserModel.findOne({ email }).select("+passwordHash");
    // Constant-time bcrypt check even when user does not exist to prevent timing enumeration
    const dummyHash =
      "$2b$12$C6UzMDM.H6dfI/f/IKcEeO7H/Y4nY9K0M1Q2W3E4R5T6Y7U8I9O0P";
    const valid = await bcrypt.compare(
      parsed.data.password,
      user ? user.passwordHash : dummyHash
    );
    if (!user || !valid) {
      await recordFailedLogin(rateKey);
      await recordFailedLogin(ipRateKey);
      const msg = "Invalid email or password. Please check your credentials and try again.";
      return isJson
        ? NextResponse.json({ error: msg }, { status: 401 })
        : redirectWithError(msg, rawEmail, safeNext);
    }

    await resetLoginAttempts(rateKey);
    await resetLoginAttempts(ipRateKey);

    const token = await signSessionToken({
      userId: user._id.toString(),
      email: user.email,
      name: user.name,
      role: "Admin",
    });

    await AuditLogModel.create({
      user: user.name,
      role: user.role,
      action: "AUTH",
      module: "Authentication",
      summary: `Signed in (${user.email})`,
    });

    // Never expose the raw JWT in JSON body — attach strictly as HttpOnly cookie
    const response = isJson
      ? NextResponse.json({
          user: {
            id: user._id.toString(),
            email: user.email,
            name: user.name,
            role: user.role,
          },
        })
      : new NextResponse(null, {
          status: 303,
          headers: { Location: safeNext },
        });

    attachSessionCookie(response, token, request);
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    return response;
  } catch (err) {
    console.error("Login error:", err);
    const msg = "Authentication service error. Please verify MongoDB is running.";
    return isJson
      ? NextResponse.json({ error: msg }, { status: 500 })
      : redirectWithError(msg, rawEmail, "/");
  }
}
