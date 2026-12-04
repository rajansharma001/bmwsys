import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { DATE_REGEX, dailyCashClosingSchema } from "@/lib/validators";
import { AuditLogModel, DailyCashClosingModel, toDailyCashDTO } from "@/models";
import { formatDDMMYYYY, formatNPR } from "@/lib/format";

const lockToggleSchema = z.object({
  date: z.string().regex(DATE_REGEX, "Date must be YYYY-MM-DD."),
  isLocked: z.boolean(),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  await connectDB();
  const list = await DailyCashClosingModel.find({}).sort({ date: -1 }).lean();
  return NextResponse.json({ dailyClosings: list.map(toDailyCashDTO) });
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const body = await request.json().catch(() => null);
    const parsed = dailyCashClosingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid daily cash data." },
        { status: 400 }
      );
    }

    const { date, openingCash, actualClosingCash, remarks } = parsed.data;

    const record = await DailyCashClosingModel.findOneAndUpdate(
      { date },
      {
        $set: {
          openingCash,
          actualClosingCash,
          remarks,
          ...(actualClosingCash !== null
            ? { closedBy: auth.user.name, closedAt: new Date(), isLocked: true }
            : { closedBy: "", closedAt: null, isLocked: false }),
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "CLOSING",
      module: "Daily Cash",
      summary:
        actualClosingCash !== null
          ? `Saved daily cash closing for ${formatDDMMYYYY(date)} — Opening ${formatNPR(openingCash)}, Actual ${formatNPR(actualClosingCash)}`
          : `Updated opening cash for ${formatDDMMYYYY(date)} to ${formatNPR(openingCash)}`,
    });

    return NextResponse.json({
      dailyClosing: toDailyCashDTO(record.toObject()),
    });
  } catch (err) {
    console.error("POST /api/daily-cash error:", err);
    return NextResponse.json(
      { error: "Failed to save daily cash reconciliation." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const body = await request.json().catch(() => null);
    const parsed = lockToggleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid lock payload." },
        { status: 400 }
      );
    }

    const { date, isLocked } = parsed.data;
    const record = await DailyCashClosingModel.findOneAndUpdate(
      { date },
      { $set: { isLocked }, $setOnInsert: { openingCash: 0, actualClosingCash: null, remarks: "" } },
      { upsert: true, returnDocument: "after" }
    );

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "CLOSING",
      module: "Daily Cash",
      summary: `${isLocked ? "Locked" : "Unlocked"} cash book for ${formatDDMMYYYY(date)}`,
    });

    return NextResponse.json({
      dailyClosing: toDailyCashDTO(record.toObject()),
    });
  } catch (err) {
    console.error("PATCH /api/daily-cash error:", err);
    return NextResponse.json(
      { error: "Failed to update cash lock state." },
      { status: 500 }
    );
  }
}
