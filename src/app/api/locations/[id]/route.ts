import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { locationCreateSchema } from "@/lib/validators";
import { AuditLogModel, LocationModel, toLocationDTO } from "@/models";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid location ID." }, { status: 400 });
  }

  try {
    await connectDB();
    const existing = await LocationModel.findById(id);
    if (!existing) {
      return NextResponse.json({ error: "Location not found." }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const parsed = locationCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid location data." },
        { status: 400 }
      );
    }

    const name = parsed.data.name.trim();
    const code = (parsed.data.code || "").trim().toUpperCase();

    const dup = await LocationModel.findOne({
      name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
    }).lean();
    if (dup && dup._id.toString() !== existing._id.toString()) {
      return NextResponse.json(
        { error: `Location "${name}" already exists.` },
        { status: 409 }
      );
    }

    const prevName = existing.name;
    existing.name = name;
    existing.code = code;
    await existing.save();

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "UPDATE",
      module: "Locations",
      summary: `Updated destination "${prevName}" → "${name}"${code ? ` (${code})` : ""}`,
    });

    return NextResponse.json({ location: toLocationDTO(existing.toObject()) });
  } catch (err) {
    console.error("PUT /api/locations/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update location." },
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
    return NextResponse.json({ error: "Invalid location ID." }, { status: 400 });
  }

  try {
    await connectDB();
    const deleted = await LocationModel.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Location not found." }, { status: 404 });
    }

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "DELETE",
      module: "Locations",
      summary: `Removed route location "${deleted.name}" from destinations dropdown`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/locations/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to remove location." },
      { status: 500 }
    );
  }
}
