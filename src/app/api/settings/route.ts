import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { AppSettingsModel, AuditLogModel, toSettingsDTO } from "@/models";

const settingsSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required.").max(140),
  companyTagline: z.string().trim().max(200).optional().default(""),
  address: z.string().trim().max(240).optional().default(""),
  phone: z.string().trim().max(60).optional().default(""),
  panNumber: z.string().trim().max(40).optional().default(""),
});

export async function PUT(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const body = await request.json().catch(() => null);
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settings." },
        { status: 400 }
      );
    }

    const updated = await AppSettingsModel.findOneAndUpdate(
      { key: "default" },
      {
        $set: {
          companyName: parsed.data.companyName,
          companyTagline: parsed.data.companyTagline,
          address: parsed.data.address,
          phone: parsed.data.phone,
          panNumber: parsed.data.panNumber,
        },
      },
      { upsert: true, returnDocument: "after" }
    ).lean();

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "SETTINGS",
      module: "Company Settings",
      summary: `Updated company profile to "${parsed.data.companyName}"`,
    });

    return NextResponse.json({ settings: toSettingsDTO(updated) });
  } catch (err) {
    console.error("PUT /api/settings error:", err);
    return NextResponse.json(
      { error: "Failed to save company settings." },
      { status: 500 }
    );
  }
}
