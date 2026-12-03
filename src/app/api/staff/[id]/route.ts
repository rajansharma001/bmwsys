import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { AuditLogModel, StaffModel } from "@/models";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid staff ID." }, { status: 400 });
  }

  try {
    await connectDB();
    const deleted = await StaffModel.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Staff member not found." }, { status: 404 });
    }

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "DELETE",
      module: "Staff",
      summary: `Removed staff member "${deleted.name}" from dropdown directory`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/staff/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to remove staff member." },
      { status: 500 }
    );
  }
}
