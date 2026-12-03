import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { systemBalanceCreateSchema } from "@/lib/validators";
import { AuditLogModel, SystemBalanceModel, toSystemBalanceDTO } from "@/models";
import { formatDDMMYYYY, formatNPR } from "@/lib/format";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  await connectDB();
  const list = await SystemBalanceModel.find({}).sort({ date: -1 }).lean();
  return NextResponse.json({ systemBalances: list.map(toSystemBalanceDTO) });
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const body = await request.json().catch(() => null);
    const parsed = systemBalanceCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid system balance input." },
        { status: 400 }
      );
    }

    const { date, amount, remarks } = parsed.data;
    const existing = await SystemBalanceModel.findOne({ date });

    if (existing) {
      const prevAmt = existing.amount;
      existing.editHistory.push({
        editedAt: new Date(),
        editedBy: auth.user.name,
        previousAmount: prevAmt,
        newAmount: amount,
        note: remarks || "Updated daily manual entry for same date",
      });
      existing.amount = amount;
      if (remarks) existing.remarks = remarks;
      await existing.save();

      await AuditLogModel.create({
        user: auth.user.name,
        role: auth.user.role,
        action: "UPDATE",
        module: "System Balance",
        summary: `Updated manual System Balance for ${formatDDMMYYYY(date)}: ${formatNPR(prevAmt)} → ${formatNPR(amount)}`,
      });

      return NextResponse.json({
        systemBalance: toSystemBalanceDTO(existing.toObject()),
      });
    }

    const created = await SystemBalanceModel.create({
      date,
      amount,
      remarks,
      enteredBy: auth.user.name,
      enteredAt: new Date(),
      editHistory: [],
    });

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "CREATE",
      module: "System Balance",
      summary: `Entered daily manual System Balance of ${formatNPR(amount)} for ${formatDDMMYYYY(date)}`,
    });

    return NextResponse.json(
      { systemBalance: toSystemBalanceDTO(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/system-balances error:", err);
    return NextResponse.json(
      { error: "Failed to save system balance." },
      { status: 500 }
    );
  }
}
