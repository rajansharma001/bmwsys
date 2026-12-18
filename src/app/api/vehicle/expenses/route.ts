import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import {
  generateNextVehicleCode,
  getVehicleModels,
  toVehicleExpenseDTO,
} from "@/lib/vehicle/models";
import { vehicleExpenseInputSchema } from "@/lib/vehicle/validators";
import { formatNPR } from "@/lib/format";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const conn = await connectVehicleDB();
    const { VehicleExpenseModel } = getVehicleModels(conn);
    const list = await VehicleExpenseModel.find({})
      .sort({ date: -1, createdAt: -1 })
      .lean();
    return NextResponse.json({ expenses: list.map(toVehicleExpenseDTO) });
  } catch (err) {
    console.error("GET /api/vehicle/expenses error:", err);
    return NextResponse.json({ error: "Failed to load expenses." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const conn = await connectVehicleDB();
    const {
      VehicleExpenseModel,
      VehicleModel,
      DriverModel,
      VehicleAccountModel,
      VehicleAuditLogModel,
    } = getVehicleModels(conn);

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
    if (!accountId) {
      const fallback =
        (await VehicleAccountModel.findOne({ isDefault: true, isActive: true }).lean()) ||
        (await VehicleAccountModel.findOne({ isActive: true }).lean());
      if (fallback) {
        accountId = fallback._id;
        accountName = fallback.name;
      }
    }

    // Automated Rule: Fuel entry + odometer compares against previous odometer to compute mileage & flag sudden drops
    let previousOdometer: number | null = null;
    let computedMileage: number | null = null;
    let mileageAlert = false;

    if (vehicleId && input.odometer !== null && input.odometer > 0) {
      const priorFuelLogs = await VehicleExpenseModel.find({
        vehicleId,
        category: "Oil/Fuel",
      })
        .sort({ date: -1, createdAt: -1 })
        .lean();

      const priorWithOdo = priorFuelLogs.find(
        (e) =>
          typeof e.odometer === "number" &&
          e.odometer > 0 &&
          e.odometer < input.odometer!
      );

      if (priorWithOdo && typeof priorWithOdo.odometer === "number") {
        previousOdometer = priorWithOdo.odometer;
      } else if (
        vehicleDoc &&
        vehicleDoc.currentOdometer > 0 &&
        vehicleDoc.currentOdometer < input.odometer
      ) {
        previousOdometer = vehicleDoc.currentOdometer;
      }

      if (
        input.category === "Oil/Fuel" &&
        previousOdometer !== null &&
        input.fuelLiters !== null &&
        input.fuelLiters > 0
      ) {
        const dist = input.odometer - previousOdometer;
        if (dist > 0) {
          computedMileage = Math.round((dist / input.fuelLiters) * 100) / 100;
          const pastMileages = priorFuelLogs
            .map((e) => e.computedMileage)
            .filter((m): m is number => typeof m === "number" && m > 0);
          if (pastMileages.length > 0) {
            const avg =
              pastMileages.reduce((s, m) => s + m, 0) / pastMileages.length;
            // Flag abnormal drop (>25% below historical average)
            if (computedMileage < avg * 0.75) {
              mileageAlert = true;
            }
          }
        }
      }

      // Auto-advance vehicle current odometer if new reading is higher
      if (vehicleDoc && input.odometer > (vehicleDoc.currentOdometer || 0)) {
        vehicleDoc.currentOdometer = input.odometer;
        await vehicleDoc.save();
      }
    }

    const voucherNo = await generateNextVehicleCode(conn, "expenseVoucher", "EXP");
    const created = await VehicleExpenseModel.create({
      voucherNo,
      date: input.date,
      category: input.category,
      vehicleId,
      vehiclePlate,
      driverId,
      driverName,
      amount: input.amount,
      paymentMethod: input.paymentMethod,
      accountId,
      accountName,
      odometer: input.odometer,
      previousOdometer,
      fuelLiters: input.fuelLiters,
      computedMileage,
      mileageAlert,
      billPhoto: input.billPhoto || "",
      remarks: input.remarks || "",
      createdBy: auth.user.name,
    });

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "CREATE",
      module: "Expenses",
      summary: `Logged ${voucherNo} (${input.category}) of ${formatNPR(input.amount)}${vehiclePlate ? ` for ${vehiclePlate}` : " (General)"}${driverName ? ` · ${driverName}` : ""}`,
    });

    return NextResponse.json(
      { expense: toVehicleExpenseDTO(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/vehicle/expenses error:", err);
    return NextResponse.json({ error: "Failed to save expense." }, { status: 500 });
  }
}
