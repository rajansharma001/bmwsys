import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import {
  generateNextVehicleCode,
  getVehicleModels,
  toTripDTO,
} from "@/lib/vehicle/models";
import { tripInputSchema } from "@/lib/vehicle/validators";
import { calculateTripDays } from "@/lib/vehicle/calculations";
import { formatNPR } from "@/lib/format";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid trip ID." }, { status: 400 });
  }

  try {
    const conn = await connectVehicleDB();
    const {
      TripModel,
      VehicleModel,
      DriverModel,
      VehicleAccountModel,
      VehicleExpenseModel,
      VehicleAuditLogModel,
    } = getVehicleModels(conn);

    const existing = await TripModel.findById(id);
    if (!existing) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const parsed = tripInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid trip data." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (!mongoose.Types.ObjectId.isValid(input.vehicleId)) {
      return NextResponse.json({ error: "Invalid vehicle selected." }, { status: 400 });
    }
    const vehicle = await VehicleModel.findById(input.vehicleId).lean();
    if (!vehicle) {
      return NextResponse.json({ error: "Selected vehicle not found." }, { status: 404 });
    }

    let driverId: mongoose.Types.ObjectId | null = null;
    let driverName = "";
    if (input.driverId && mongoose.Types.ObjectId.isValid(input.driverId)) {
      const driver = await DriverModel.findById(input.driverId).lean();
      if (driver) {
        driverId = driver._id;
        driverName = driver.fullName;
      }
    }

    const days = calculateTripDays(input.fromDate, input.toDate);
    const paidAmount =
      Math.round((existing.payments || []).reduce((s, p) => s + p.amount, 0) * 100) / 100;
    if (input.fare < paidAmount) {
      return NextResponse.json(
        { error: `Fare cannot be less than already paid amount (${formatNPR(paidAmount)}).` },
        { status: 400 }
      );
    }
    const balanceDue = Math.max(0, Math.round((input.fare - paidAmount) * 100) / 100);
    const paymentStatus =
      paidAmount >= input.fare && input.fare > 0
        ? "Paid"
        : paidAmount > 0
        ? "Partial"
        : "Unpaid";

    existing.fromDate = input.fromDate;
    existing.toDate = input.toDate;
    existing.days = days;
    existing.vehicleId = vehicle._id;
    existing.vehiclePlate = vehicle.plateNumber;
    existing.vehicleModel = vehicle.modelType;
    existing.driverId = driverId;
    existing.driverName = driverName;
    existing.route = input.route || "";
    existing.fare = input.fare;
    existing.payeeName = input.payeeName;
    existing.contactNumber = input.contactNumber || "";
    existing.remarks = input.remarks || "";
    existing.paidAmount = paidAmount;
    existing.balanceDue = balanceDue;
    existing.paymentStatus = paymentStatus;
    await existing.save();

    if (input.tripExpense !== undefined) {
      const tripExpenseAmt =
        input.tripExpense > 0 ? Math.round(input.tripExpense * 100) / 100 : 0;
      const linkedExpense = await VehicleExpenseModel.findOne({ tripId: existing._id });
      const expNote = (input.tripExpenseNote || "").trim();

      if (tripExpenseAmt > 0) {
        if (linkedExpense) {
          linkedExpense.amount = tripExpenseAmt;
          linkedExpense.date = input.fromDate;
          linkedExpense.category = "Other";
          linkedExpense.vehicleId = vehicle._id;
          linkedExpense.vehiclePlate = vehicle.plateNumber;
          linkedExpense.driverId = driverId;
          linkedExpense.driverName = driverName;
          linkedExpense.remarks = expNote || `Trip expense (${existing.tripCode})`;
          linkedExpense.tripCode = existing.tripCode;
          await linkedExpense.save();
        } else {
          const fallback =
            (await VehicleAccountModel.findOne({ isDefault: true, isActive: true }).lean()) ||
            (await VehicleAccountModel.findOne({ isActive: true }).lean());
          const voucherNo = await generateNextVehicleCode(conn, "expenseVoucher", "EXP");
          await VehicleExpenseModel.create({
            voucherNo,
            date: input.fromDate,
            category: "Other",
            vehicleId: vehicle._id,
            vehiclePlate: vehicle.plateNumber,
            driverId,
            driverName,
            amount: tripExpenseAmt,
            paymentMethod: "Bank",
            accountId: fallback?._id ?? null,
            accountName: fallback?.name ?? "",
            odometer: null,
            previousOdometer: null,
            fuelLiters: null,
            computedMileage: null,
            mileageAlert: false,
            billPhoto: "",
            remarks: expNote || `Trip expense (${existing.tripCode})`,
            tripId: existing._id,
            tripCode: existing.tripCode,
            createdBy: auth.user.name,
          });
        }
      } else if (linkedExpense) {
        await VehicleExpenseModel.deleteMany({ tripId: existing._id });
      }
    }

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "UPDATE",
      module: "Trips",
      summary: `Updated ${existing.tripCode} (${vehicle.plateNumber}, ${input.payeeName}, Fare ${formatNPR(input.fare)})`,
    });

    return NextResponse.json({ trip: toTripDTO(existing.toObject()) });
  } catch (err) {
    console.error("PUT /api/vehicle/trips/[id] error:", err);
    return NextResponse.json({ error: "Failed to update trip." }, { status: 500 });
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
    return NextResponse.json({ error: "Invalid trip ID." }, { status: 400 });
  }

  try {
    const conn = await connectVehicleDB();
    const { TripModel, VehicleExpenseModel, VehicleAuditLogModel } = getVehicleModels(conn);
    const deleted = await TripModel.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }
    await VehicleExpenseModel.deleteMany({ tripId: deleted._id });

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "DELETE",
      module: "Trips",
      summary: `Deleted ${deleted.tripCode} (${deleted.vehiclePlate}, ${deleted.payeeName}, Fare ${formatNPR(deleted.fare)})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/vehicle/trips/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete trip." }, { status: 500 });
  }
}
