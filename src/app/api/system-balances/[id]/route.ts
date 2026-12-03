import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { systemBalanceEditSchema } from "@/lib/validators";
import { AuditLogModel, SystemBalanceModel, toSystemBalanceDTO } from "@/models";
import { formatDDMMYYYY, formatNPR } from "@/lib/format";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid entry ID." }, { status: 400 });
  }

  try {
    await connectDB();
    const body = await request.json().catch(() => null);
    const parsed = systemBalanceEditSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid correction data." },
        { status: 400 }
      );
    }

    const entry = await SystemBalanceModel.findById(id);
    if (!entry) {
      return NextResponse.json({ error: "Record not found." }, { status: 404 });
    }

    const previousAmount = entry.amount;
    entry.editHistory.push({
      editedAt: new Date(),
      editedBy: auth.user.name,
      previousAmount,
      newAmount: parsed.data.amount,
      note: parsed.data.editNote,
    });
    entry.amount = parsed.data.amount;
    entry.remarks = parsed.data.remarks;
    await entry.save();

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "UPDATE",
      module: "System Balance",
      summary: `Corrected manual System Balance for ${formatDDMMYYYY(entry.date)}: ${formatNPR(previousAmount)} → ${formatNPR(entry.amount)}`,
    });

    return NextResponse.json({
      systemBalance: toSystemBalanceDTO(entry.toObject()),
    });
  } catch (err) {
    console.error("PUT /api/system-balances/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update system balance." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid entry ID." }, { status: 400 });
  }

  try {
    await connectDB();
    const deleted = await SystemBalanceModel.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Record not found." }, { status: 404 });
    }

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "DELETE",
      module: "System Balance",
      summary: `Deleted manual System Balance entry for ${formatDDMMYYYY(deleted.date)} (${formatNPR(deleted.amount)})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/system-balances/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete system balance." },
      { status: 500 }
    );
  }
}
