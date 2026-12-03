import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { attachSessionCookie, requireAuth, signSessionToken } from "@/lib/auth";
import { changePasswordSchema } from "@/lib/validators";
import { AuditLogModel, UserModel } from "@/models";

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const body = await request.json().catch(() => null);
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid password input." },
        { status: 400 }
      );
    }

    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return NextResponse.json(
        { error: "New password must be different from your current password." },
        { status: 400 }
      );
    }

    const user = await UserModel.findById(auth.user.id).select("+passwordHash");
    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const matches = await bcrypt.compare(
      parsed.data.currentPassword,
      user.passwordHash
    );
    if (!matches) {
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 400 }
      );
    }

    user.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    await user.save();

    await AuditLogModel.create({
      user: user.name,
      role: user.role,
      action: "AUTH",
      module: "Security",
      summary: "Changed account password",
    });

    const freshToken = await signSessionToken({
      userId: user._id.toString(),
      email: user.email,
      name: user.name,
      role: "Admin",
    });
    const res = NextResponse.json({ ok: true });
    attachSessionCookie(res, freshToken, request);
    return res;
  } catch (err) {
    console.error("Change password error:", err);
    return NextResponse.json(
      { error: "Failed to update password." },
      { status: 500 }
    );
  }
}
