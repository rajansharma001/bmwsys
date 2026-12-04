import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { staffCreateSchema } from "@/lib/validators";
import { AuditLogModel, StaffModel, toStaffDTO } from "@/models";

export async function PUT(
  request: NextRequest,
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
    const existing = await StaffModel.findById(id);
    if (!existing) {
      return NextResponse.json({ error: "Staff member not found." }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const parsed = staffCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid staff data." },
        { status: 400 }
      );
    }

    const name = parsed.data.name.trim();
    const designation = (parsed.data.designation || "Booking Staff").trim();
    const phone = (parsed.data.phone || "").trim();

    const dup = await StaffModel.findOne({
      name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
    }).lean();
    if (dup && dup._id.toString() !== existing._id.toString()) {
      return NextResponse.json(
        { error: `Staff member "${name}" already exists.` },
        { status: 409 }
      );
    }

    const prevName = existing.name;
    existing.name = name;
    existing.designation = designation;
    existing.phone = phone;
    await existing.save();

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "UPDATE",
      module: "Staff",
      summary: `Updated staff "${prevName}" → "${name}" (${designation})`,
    });

    return NextResponse.json({ staff: toStaffDTO(existing.toObject()) });
  } catch (err) {
    console.error("PUT /api/staff/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update staff member." },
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
