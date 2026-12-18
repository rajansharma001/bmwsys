import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import { getVehicleModels, toVehicleDTO } from "@/lib/vehicle/models";
import { vehicleInputSchema } from "@/lib/vehicle/validators";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid vehicle ID." }, { status: 400 });
  }

  try {
    const conn = await connectVehicleDB();
    const {
      VehicleModel,
      DriverModel,
      TripModel,
      VehicleExpenseModel,
      VehicleAuditLogModel,
    } = getVehicleModels(conn);

    const existing = await VehicleModel.findById(id);
    if (!existing) {
      return NextResponse.json({ error: "Vehicle not found." }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const parsed = vehicleInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid vehicle data." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const plate = input.plateNumber.trim().toUpperCase();
    const dup = await VehicleModel.findOne({ plateNumber: plate }).lean();
    if (dup && dup._id.toString() !== existing._id.toString()) {
      return NextResponse.json(
        { error: `Vehicle plate "${plate}" is already registered.` },
        { status: 409 }
      );
    }

    const plateChanged = existing.plateNumber !== plate || existing.modelType !== input.modelType;

    existing.plateNumber = plate;
    existing.modelType = input.modelType;
    existing.seatingCapacity = input.seatingCapacity;
    existing.status = input.status;
    existing.currentOdometer = input.currentOdometer;
    existing.insuranceExpiry = input.insuranceExpiry;
    existing.taxBluebookExpiry = input.taxBluebookExpiry;
    existing.routePermitExpiry = input.routePermitExpiry;
    existing.fitnessExpiry = input.fitnessExpiry;
    existing.notes = input.notes;
    await existing.save();

    if (plateChanged) {
      await Promise.all([
        DriverModel.updateMany(
          { defaultVehicleId: existing._id },
          { $set: { defaultVehiclePlate: plate } }
        ),
        TripModel.updateMany(
          { vehicleId: existing._id },
          { $set: { vehiclePlate: plate, vehicleModel: input.modelType } }
        ),
        VehicleExpenseModel.updateMany(
          { vehicleId: existing._id },
          { $set: { vehiclePlate: plate } }
        ),
      ]);
    }

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "UPDATE",
      module: "Vehicles",
      summary: `Updated vehicle ${existing.plateNumber} (${existing.modelType}, ${existing.status})`,
    });

    return NextResponse.json({ vehicle: toVehicleDTO(existing.toObject()) });
  } catch (err) {
    console.error("PUT /api/vehicle/vehicles/[id] error:", err);
    return NextResponse.json({ error: "Failed to update vehicle." }, { status: 500 });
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
    return NextResponse.json({ error: "Invalid vehicle ID." }, { status: 400 });
  }

  try {
    const conn = await connectVehicleDB();
    const {
      VehicleModel,
      TripModel,
      VehicleExpenseModel,
      DriverModel,
      VehicleAuditLogModel,
    } = getVehicleModels(conn);

    const existing = await VehicleModel.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: "Vehicle not found." }, { status: 404 });
    }

    const [tripCount, expenseCount] = await Promise.all([
      TripModel.countDocuments({ vehicleId: existing._id }),
      VehicleExpenseModel.countDocuments({ vehicleId: existing._id }),
    ]);

    if (tripCount > 0 || expenseCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete ${existing.plateNumber}: it has ${tripCount} trip(s) and ${expenseCount} expense(s). Mark it as Inactive instead.`,
        },
        { status: 409 }
      );
    }

    await DriverModel.updateMany(
      { defaultVehicleId: existing._id },
      { $set: { defaultVehicleId: null, defaultVehiclePlate: "" } }
    );
    await VehicleModel.findByIdAndDelete(id);

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "DELETE",
      module: "Vehicles",
      summary: `Deleted vehicle ${existing.plateNumber} (${existing.modelType})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/vehicle/vehicles/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete vehicle." }, { status: 500 });
  }
}
