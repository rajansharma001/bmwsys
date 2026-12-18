import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import {
  generateNextVehicleCode,
  getVehicleModels,
  ITripPaymentSubdoc,
  toTripDTO,
} from "@/lib/vehicle/models";
import { tripInputSchema } from "@/lib/vehicle/validators";
import { calculateTripDays } from "@/lib/vehicle/calculations";
import { formatNPR } from "@/lib/format";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const conn = await connectVehicleDB();
    const { TripModel } = getVehicleModels(conn);
    const list = await TripModel.find({}).sort({ fromDate: -1, createdAt: -1 }).lean();
    return NextResponse.json({ trips: list.map(toTripDTO) });
  } catch (err) {
    console.error("GET /api/vehicle/trips error:", err);
    return NextResponse.json({ error: "Failed to load trips." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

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
    const payments: Array<Omit<ITripPaymentSubdoc, "_id" | "createdAt">> = [];

    if (input.initialPayment && input.initialPayment.amount > 0) {
      const initPay = input.initialPayment;
      const appliedAmount = Math.min(input.fare, initPay.amount);
      let accountId: mongoose.Types.ObjectId | null = null;
      let accountName = "";

      if (initPay.accountId && mongoose.Types.ObjectId.isValid(initPay.accountId)) {
        const acc = await VehicleAccountModel.findById(initPay.accountId).lean();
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

      payments.push({
        amount: appliedAmount,
        paidDate: initPay.paidDate || input.fromDate,
        paymentMethod: initPay.paymentMethod,
        accountId,
        accountName,
        referenceNo: initPay.referenceNo || "",
        remarks: initPay.remarks || "Advance / Initial Payment",
      });
    }

    const paidAmount = Math.round(payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
    const balanceDue = Math.max(0, Math.round((input.fare - paidAmount) * 100) / 100);
    const paymentStatus =
      paidAmount >= input.fare && input.fare > 0
        ? "Paid"
        : paidAmount > 0
        ? "Partial"
        : "Unpaid";

    const tripCode = await generateNextVehicleCode(conn, "tripCode", "TRP");
    const created = await TripModel.create({
      tripCode,
      fromDate: input.fromDate,
      toDate: input.toDate,
      days,
      vehicleId: vehicle._id,
      vehiclePlate: vehicle.plateNumber,
      vehicleModel: vehicle.modelType,
      driverId,
      driverName,
      route: input.route || "",
      fare: input.fare,
      payeeName: input.payeeName,
      contactNumber: input.contactNumber || "",
      remarks: input.remarks || "",
      payments,
      paidAmount,
      balanceDue,
      paymentStatus,
      createdBy: auth.user.name,
    });

    const tripExpenseAmt =
      typeof input.tripExpense === "number" && input.tripExpense > 0
        ? Math.round(input.tripExpense * 100) / 100
        : 0;

    if (tripExpenseAmt > 0) {
      let expAccountId: mongoose.Types.ObjectId | null = payments[0]?.accountId ?? null;
      let expAccountName = payments[0]?.accountName ?? "";
      if (!expAccountId) {
        const fallback =
          (await VehicleAccountModel.findOne({ isDefault: true, isActive: true }).lean()) ||
          (await VehicleAccountModel.findOne({ isActive: true }).lean());
        if (fallback) {
          expAccountId = fallback._id;
          expAccountName = fallback.name;
        }
      }
      const voucherNo = await generateNextVehicleCode(conn, "expenseVoucher", "EXP");
      const expNote = (input.tripExpenseNote || "").trim();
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
        accountId: expAccountId,
        accountName: expAccountName,
        odometer: null,
        previousOdometer: null,
        fuelLiters: null,
        computedMileage: null,
        mileageAlert: false,
        billPhoto: "",
        remarks: expNote || `Trip expense (${tripCode})`,
        tripId: created._id,
        tripCode,
        createdBy: auth.user.name,
      });
    }

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "CREATE",
      module: "Trips",
      summary: `Booked ${tripCode} for ${vehicle.plateNumber} (${input.payeeName}, ${days}d, Fare ${formatNPR(input.fare)}, ${paymentStatus}${tripExpenseAmt > 0 ? `, Trip Exp ${formatNPR(tripExpenseAmt)}` : ""})`,
    });

    return NextResponse.json(
      { trip: toTripDTO(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/vehicle/trips error:", err);
    return NextResponse.json({ error: "Failed to save trip." }, { status: 500 });
  }
}
