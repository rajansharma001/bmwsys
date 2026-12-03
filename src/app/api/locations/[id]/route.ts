import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { AuditLogModel, LocationModel } from "@/models";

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
