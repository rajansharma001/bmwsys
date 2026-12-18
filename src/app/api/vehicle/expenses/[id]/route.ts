import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import { getVehicleModels, toVehicleExpenseDTO } from "@/lib/vehicle/models";
import { vehicleExpenseInputSchema } from "@/lib/vehicle/validators";
import { formatNPR } from "@/lib/format";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid expense ID." }, { status: 400 });
  }

  try {
    const conn = await connectVehicleDB();
    const {
      VehicleExpenseModel,
      VehicleModel,
      DriverModel,
      VehicleAccountModel,
      VehicleAuditLogModel,
    } = getVehicleModels(conn);

    const existing = await VehicleExpenseModel.findById(id);
    if (!existing) {
      return NextResponse.json({ error: "Expense not found." }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const parsed = vehicleExpenseInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid expense data." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    let vehicleId: mongoose.Types.ObjectId | null = null;
    let vehiclePlate = "";
    let vehicleDoc = null;
    if (input.vehicleId && mongoose.Types.ObjectId.isValid(input.vehicleId)) {
      vehicleDoc = await VehicleModel.findById(input.vehicleId);
      if (vehicleDoc) {
        vehicleId = vehicleDoc._id;
        vehiclePlate = vehicleDoc.plateNumber;
      }
    }

    let driverId: mongoose.Types.ObjectId | null = null;
    let driverName = "";
    if (input.driverId && mongoose.Types.ObjectId.isValid(input.driverId)) {
      const drv = await DriverModel.findById(input.driverId).lean();
      if (drv) {
        driverId = drv._id;
        driverName = drv.fullName;
      }
    }

    let accountId: mongoose.Types.ObjectId | null = null;
    let accountName = "";
    if (input.accountId && mongoose.Types.ObjectId.isValid(input.accountId)) {
      const acc = await VehicleAccountModel.findById(input.accountId).lean();
      if (acc) {
        accountId = acc._id;
        accountName = acc.name;
      }
    }

    // Recompute fuel mileage if applicable
    let previousOdometer = existing.previousOdometer;
    let computedMileage: number | null = null;
    let mileageAlert = false;

    if (
      vehicleId &&
      input.category === "Oil/Fuel" &&
      input.odometer !== null &&
      input.odometer > 0
    ) {
      const priorFuelLogs = await VehicleExpenseModel.find({
        vehicleId,
        category: "Oil/Fuel",
      })
        .sort({ date: -1, createdAt: -1 })
        .lean();

      const otherLogs = priorFuelLogs.filter(
        (e) => e._id.toString() !== existing._id.toString()
      );
      const priorWithOdo = otherLogs.find(
        (e) =>
          typeof e.odometer === "number" &&
          e.odometer > 0 &&
          e.odometer < input.odometer!
      );
      previousOdometer = priorWithOdo?.odometer ?? null;

      if (
        previousOdometer !== null &&
        input.fuelLiters !== null &&
        input.fuelLiters > 0
      ) {
        const dist = input.odometer - previousOdometer;
        if (dist > 0) {
          computedMileage = Math.round((dist / input.fuelLiters) * 100) / 100;
          const pastMileages = otherLogs
            .map((e) => e.computedMileage)
            .filter((m): m is number => typeof m === "number" && m > 0);
          if (pastMileages.length > 0) {
            const avg =
              pastMileages.reduce((s, m) => s + m, 0) / pastMileages.length;
            if (computedMileage < avg * 0.75) {
              mileageAlert = true;
            }
          }
        }
      }

      if (vehicleDoc && input.odometer > (vehicleDoc.currentOdometer || 0)) {
        vehicleDoc.currentOdometer = input.odometer;
        await vehicleDoc.save();
      }
    } else {
      previousOdometer = null;
    }

    existing.date = input.date;
    existing.category = input.category;
    existing.vehicleId = vehicleId;
    existing.vehiclePlate = vehiclePlate;
    existing.driverId = driverId;
    existing.driverName = driverName;
    existing.amount = input.amount;
    existing.paymentMethod = input.paymentMethod;
    existing.accountId = accountId;
    existing.accountName = accountName;
    existing.odometer = input.odometer;
    existing.previousOdometer = previousOdometer;
    existing.fuelLiters = input.fuelLiters;
    existing.computedMileage = computedMileage;
    existing.mileageAlert = mileageAlert;
    existing.billPhoto = input.billPhoto || "";
    existing.remarks = input.remarks || "";
    await existing.save();

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "UPDATE",
      module: "Expenses",
      summary: `Updated ${existing.voucherNo} (${existing.category}, ${formatNPR(existing.amount)})`,
    });

    return NextResponse.json({ expense: toVehicleExpenseDTO(existing.toObject()) });
  } catch (err) {
    console.error("PUT /api/vehicle/expenses/[id] error:", err);
    return NextResponse.json({ error: "Failed to update expense." }, { status: 500 });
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
    return NextResponse.json({ error: "Invalid expense ID." }, { status: 400 });
  }

  try {
    const conn = await connectVehicleDB();
    const { VehicleExpenseModel, VehicleAuditLogModel } = getVehicleModels(conn);
    const deleted = await VehicleExpenseModel.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Expense not found." }, { status: 404 });
    }

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "DELETE",
      module: "Expenses",
      summary: `Deleted ${deleted.voucherNo} (${deleted.category}, ${formatNPR(deleted.amount)})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/vehicle/expenses/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete expense." }, { status: 500 });
  }
}
