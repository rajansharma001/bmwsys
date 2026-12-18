import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import { getVehicleModels, toDriverDTO } from "@/lib/vehicle/models";
import { driverInputSchema } from "@/lib/vehicle/validators";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid driver ID." }, { status: 400 });
  }

  try {
    const conn = await connectVehicleDB();
    const {
      DriverModel,
      VehicleModel,
      TripModel,
      VehicleExpenseModel,
      VehicleAuditLogModel,
    } = getVehicleModels(conn);

    const existing = await DriverModel.findById(id);
    if (!existing) {
      return NextResponse.json({ error: "Driver not found." }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const parsed = driverInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid driver data." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    let defaultVehicleId: mongoose.Types.ObjectId | null = null;
    let defaultVehiclePlate = "";

    if (
      input.defaultVehicleId &&
      mongoose.Types.ObjectId.isValid(input.defaultVehicleId)
    ) {
      const veh = await VehicleModel.findById(input.defaultVehicleId).lean();
      if (veh) {
        defaultVehicleId = veh._id;
        defaultVehiclePlate = veh.plateNumber;
      }
    }

    const nameChanged = existing.fullName !== input.fullName;

    existing.fullName = input.fullName;
    existing.phone = input.phone;
    existing.licenseNumber = input.licenseNumber;
    existing.licenseExpiry = input.licenseExpiry;
    existing.defaultVehicleId = defaultVehicleId;
    existing.defaultVehiclePlate = defaultVehiclePlate;
    existing.salaryRate = input.salaryRate;
    existing.allowanceRate = input.allowanceRate;
    existing.status = input.status;
    existing.notes = input.notes;
    await existing.save();

    if (nameChanged) {
      await Promise.all([
        TripModel.updateMany(
          { driverId: existing._id },
          { $set: { driverName: input.fullName } }
        ),
        VehicleExpenseModel.updateMany(
          { driverId: existing._id },
          { $set: { driverName: input.fullName } }
        ),
      ]);
    }

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "UPDATE",
      module: "Drivers",
      summary: `Updated driver ${existing.fullName} (${existing.status})`,
    });

    return NextResponse.json({ driver: toDriverDTO(existing.toObject()) });
  } catch (err) {
    console.error("PUT /api/vehicle/drivers/[id] error:", err);
    return NextResponse.json({ error: "Failed to update driver." }, { status: 500 });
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
    return NextResponse.json({ error: "Invalid driver ID." }, { status: 400 });
  }

  try {
    const conn = await connectVehicleDB();
    const {
      DriverModel,
      TripModel,
      VehicleExpenseModel,
      VehicleAuditLogModel,
    } = getVehicleModels(conn);

    const existing = await DriverModel.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: "Driver not found." }, { status: 404 });
    }

    const [tripCount, expenseCount] = await Promise.all([
      TripModel.countDocuments({ driverId: existing._id }),
      VehicleExpenseModel.countDocuments({ driverId: existing._id }),
    ]);

    if (tripCount > 0 || expenseCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete ${existing.fullName}: linked to ${tripCount} trip(s) and ${expenseCount} salary/expense record(s). Mark as Inactive instead.`,
        },
        { status: 409 }
      );
    }

    await DriverModel.findByIdAndDelete(id);
    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "DELETE",
      module: "Drivers",
      summary: `Deleted driver ${existing.fullName}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/vehicle/drivers/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete driver." }, { status: 500 });
  }
}
