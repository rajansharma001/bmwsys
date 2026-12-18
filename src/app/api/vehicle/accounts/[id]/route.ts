import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import { getVehicleModels, toVehicleAccountDTO } from "@/lib/vehicle/models";
import { vehicleAccountInputSchema } from "@/lib/vehicle/validators";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid account ID." }, { status: 400 });
  }

  try {
    const conn = await connectVehicleDB();
    const { VehicleAccountModel, VehicleAuditLogModel } = getVehicleModels(conn);
    const existing = await VehicleAccountModel.findById(id);
    if (!existing) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const parsed = vehicleAccountInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid account data." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (input.isDefault) {
      await VehicleAccountModel.updateMany({}, { $set: { isDefault: false } });
    }

    existing.name = input.name;
    existing.methodType = input.methodType;
    existing.accountNumber = input.accountNumber;
    existing.openingBalance = input.openingBalance;
    existing.isDefault = input.isDefault;
    await existing.save();

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "UPDATE",
      module: "Accounts",
      summary: `Updated payment account ${existing.name}`,
    });

    return NextResponse.json({ account: toVehicleAccountDTO(existing.toObject()) });
  } catch (err) {
    console.error("PUT /api/vehicle/accounts/[id] error:", err);
    return NextResponse.json({ error: "Failed to update account." }, { status: 500 });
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
    return NextResponse.json({ error: "Invalid account ID." }, { status: 400 });
  }

  try {
    const conn = await connectVehicleDB();
    const { VehicleAccountModel, VehicleAuditLogModel } = getVehicleModels(conn);
    const activeCount = await VehicleAccountModel.countDocuments({ isActive: true });
    if (activeCount <= 1) {
      return NextResponse.json(
        { error: "At least one payment account must remain active." },
        { status: 400 }
      );
    }

    const existing = await VehicleAccountModel.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const doc = await VehicleAccountModel.findByIdAndUpdate(
      id,
      { $set: { isActive: false, isDefault: false } },
      { returnDocument: "after" }
    ).lean();

    if (!doc) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    if (existing.isDefault) {
      const nextActive = await VehicleAccountModel.findOne({ isActive: true }).sort({ createdAt: 1 }).lean();
      if (nextActive) {
        await VehicleAccountModel.findByIdAndUpdate(nextActive._id, { $set: { isDefault: true } });
      }
    }

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "DELETE",
      module: "Accounts",
      summary: `Archived payment account ${doc.name}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/vehicle/accounts/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete account." }, { status: 500 });
  }
}
