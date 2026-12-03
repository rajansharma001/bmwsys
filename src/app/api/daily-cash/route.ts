import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { dailyCashClosingSchema } from "@/lib/validators";
import { AuditLogModel, DailyCashClosingModel, toDailyCashDTO } from "@/models";
import { formatDDMMYYYY, formatNPR } from "@/lib/format";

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
            ? { closedBy: auth.user.name, closedAt: new Date() }
            : { closedBy: "", closedAt: null }),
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
