import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import {
  getVehicleModels,
  toDriverDTO,
  toTripDTO,
  toVehicleAccountDTO,
  toVehicleAuditLogDTO,
  toVehicleDTO,
  toVehicleExpenseDTO,
  toVehicleSettingsDTO,
} from "@/lib/vehicle/models";
import { SAFE_IMAGE_DATA_URL_REGEX, VMS_DATE_REGEX } from "@/lib/vehicle/validators";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const conn = await connectVehicleDB();
    const {
      VehicleModel,
      DriverModel,
      TripModel,
      VehicleExpenseModel,
      VehicleAccountModel,
      VehicleSettingsModel,
      VehicleAuditLogModel,
    } = getVehicleModels(conn);

    const [
      vehicles,
      drivers,
      trips,
      expenses,
      accounts,
      settingsDoc,
      auditLogs,
    ] = await Promise.all([
      VehicleModel.find({}).lean(),
      DriverModel.find({}).lean(),
      TripModel.find({}).lean(),
      VehicleExpenseModel.find({}).lean(),
      VehicleAccountModel.find({}).lean(),
      VehicleSettingsModel.findOne({ key: "default" }).lean(),
      VehicleAuditLogModel.find({}).sort({ timestamp: -1 }).limit(300).lean(),
    ]);

    return NextResponse.json({
      exportedAt: new Date().toISOString(),
      version: "vms-v1",
      collectionPrefix: "vms_",
      data: {
        vehicles: vehicles.map(toVehicleDTO),
        drivers: drivers.map(toDriverDTO),
        trips: trips.map(toTripDTO),
        expenses: expenses.map(toVehicleExpenseDTO),
        accounts: accounts.map(toVehicleAccountDTO),
        settings: toVehicleSettingsDTO(settingsDoc),
        auditLogs: auditLogs.map(toVehicleAuditLogDTO),
      },
    });
  } catch (err) {
    console.error("GET /api/vehicle/backup error:", err);
    return NextResponse.json({ error: "VMS backup export failed." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const conn = await connectVehicleDB();
    const {
      VehicleModel,
      DriverModel,
      TripModel,
      VehicleExpenseModel,
      VehicleAccountModel,
      VehicleSettingsModel,
      VehicleCounterModel,
      VehicleAuditLogModel,
    } = getVehicleModels(conn);

    const contentLength = Number(request.headers.get("content-length") || "0");
    if (contentLength > 15 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Backup file is too large (max 15 MB)." },
        { status: 413 }
      );
    }

    const body = await request.json().catch(() => null);
    const data = body?.data ?? body;

    if (
      !data ||
      !Array.isArray(data.vehicles) ||
      !Array.isArray(data.drivers) ||
      !Array.isArray(data.trips) ||
      !Array.isArray(data.expenses)
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid VMS backup JSON format (must contain vehicles, drivers, trips, and expenses arrays).",
        },
        { status: 400 }
      );
    }

    if (
      data.vehicles.length > 1000 ||
      data.drivers.length > 1000 ||
      data.trips.length > 50000 ||
      data.expenses.length > 50000 ||
      (Array.isArray(data.accounts) && data.accounts.length > 200)
    ) {
      return NextResponse.json(
        { error: "Backup exceeds maximum allowed record limits." },
        { status: 400 }
      );
    }

    // Validate before touching existing collections
    const plateSet = new Set<string>();
    for (const v of data.vehicles) {
      const plate = String(v?.plateNumber || "").trim().toUpperCase();
      if (plate.length < 2 || !v?.modelType) {
        return NextResponse.json(
          { error: `Backup validation failed on vehicle "${plate || "unknown"}".` },
          { status: 400 }
        );
      }
      if (plateSet.has(plate)) {
        return NextResponse.json(
          { error: `Duplicate vehicle plate "${plate}" in backup.` },
          { status: 400 }
        );
      }
      plateSet.add(plate);
    }

    const tripCodeSet = new Set<string>();
    for (const t of data.trips) {
      const code = String(t?.tripCode || "").trim();
      if (
        !code ||
        !VMS_DATE_REGEX.test(String(t?.fromDate || "")) ||
        !VMS_DATE_REGEX.test(String(t?.toDate || "")) ||
        !t?.payeeName
      ) {
        return NextResponse.json(
          { error: `Backup validation failed on trip "${code || "unknown"}".` },
          { status: 400 }
        );
      }
      if (tripCodeSet.has(code)) {
        return NextResponse.json(
          { error: `Duplicate trip code "${code}" in backup.` },
          { status: 400 }
        );
      }
      tripCodeSet.add(code);
    }

    const voucherSet = new Set<string>();
    for (const e of data.expenses) {
      const vno = String(e?.voucherNo || "").trim();
      if (!vno || !VMS_DATE_REGEX.test(String(e?.date || ""))) continue;
      if (voucherSet.has(vno)) {
        return NextResponse.json(
          { error: `Duplicate expense voucher "${vno}" in backup.` },
          { status: 400 }
        );
      }
      voucherSet.add(vno);
    }

    await Promise.all([
      VehicleModel.deleteMany({}),
      DriverModel.deleteMany({}),
      TripModel.deleteMany({}),
      VehicleExpenseModel.deleteMany({}),
      VehicleAccountModel.deleteMany({}),
      VehicleCounterModel.deleteMany({}),
    ]);

    const accountIdMap = new Map<string, mongoose.Types.ObjectId>();
    const accountsSrc = Array.isArray(data.accounts) && data.accounts.length > 0
      ? data.accounts
      : [{ id: "bank", name: "Primary Bank Account", methodType: "Bank", accountNumber: "", openingBalance: 0, isDefault: true, isActive: true }];

    for (const a of accountsSrc) {
      const created = await VehicleAccountModel.create({
        name: String(a.name || "Primary Bank Account").trim(),
        methodType: "Bank",
        accountNumber: String(a.accountNumber || ""),
        openingBalance: Math.max(0, Number(a.openingBalance) || 0),
        isDefault: Boolean(a.isDefault),
        isActive: a.isActive !== false,
      });
      if (a.id) accountIdMap.set(String(a.id), created._id);
    }

    const vehicleIdMap = new Map<string, mongoose.Types.ObjectId>();
    const vehicleByPlate = new Map<string, mongoose.Types.ObjectId>();
    for (const v of data.vehicles) {
      const plate = String(v.plateNumber).trim().toUpperCase();
      const created = await VehicleModel.create({
        plateNumber: plate,
        modelType: String(v.modelType).trim(),
        seatingCapacity: Math.max(1, Number(v.seatingCapacity) || 4),
        status: ["Active", "In Maintenance", "Inactive"].includes(v.status)
          ? v.status
          : "Active",
        currentOdometer: Math.max(0, Number(v.currentOdometer) || 0),
        insuranceExpiry: String(v.insuranceExpiry || ""),
        taxBluebookExpiry: String(v.taxBluebookExpiry || ""),
        routePermitExpiry: String(v.routePermitExpiry || ""),
        fitnessExpiry: String(v.fitnessExpiry || ""),
        notes: String(v.notes || ""),
      });
      if (v.id) vehicleIdMap.set(String(v.id), created._id);
      vehicleByPlate.set(plate, created._id);
    }

    const driverIdMap = new Map<string, mongoose.Types.ObjectId>();
    for (const d of data.drivers) {
      if (!d?.fullName) continue;
      const mappedVeh =
        (d.defaultVehicleId && vehicleIdMap.get(String(d.defaultVehicleId))) || null;
      const created = await DriverModel.create({
        fullName: String(d.fullName).trim(),
        phone: String(d.phone || ""),
        licenseNumber: String(d.licenseNumber || ""),
        licenseExpiry: String(d.licenseExpiry || ""),
        defaultVehicleId: mappedVeh,
        defaultVehiclePlate: String(d.defaultVehiclePlate || ""),
        salaryRate: Math.max(0, Number(d.salaryRate) || 0),
        allowanceRate: Math.max(0, Number(d.allowanceRate) || 0),
        status: d.status === "Inactive" ? "Inactive" : "Active",
        notes: String(d.notes || ""),
      });
      if (d.id) driverIdMap.set(String(d.id), created._id);
    }

    const tripIdMap = new Map<string, mongoose.Types.ObjectId>();
    const tripByCode = new Map<string, mongoose.Types.ObjectId>();
    for (const t of data.trips) {
      const mappedVeh =
        (t.vehicleId && vehicleIdMap.get(String(t.vehicleId))) ||
        vehicleByPlate.get(String(t.vehiclePlate || "").trim().toUpperCase());
      if (!mappedVeh) continue;
      const mappedDrv = (t.driverId && driverIdMap.get(String(t.driverId))) || null;
      const payments = Array.isArray(t.payments)
        ? t.payments.map((p: Record<string, unknown>) => ({
            amount: Math.max(0.01, Number(p.amount) || 0),
            paidDate: String(p.paidDate || t.fromDate),
            paymentMethod: "Bank",
            accountId: (p.accountId && accountIdMap.get(String(p.accountId))) || null,
            accountName: String(p.accountName || ""),
            referenceNo: String(p.referenceNo || ""),
            remarks: String(p.remarks || ""),
          }))
        : [];
      const fare = Math.max(0, Number(t.fare) || 0);
      const paidAmount = payments.reduce((s: number, p: { amount: number }) => s + p.amount, 0);
      const balanceDue = Math.max(0, fare - paidAmount);
      const paymentStatus =
        paidAmount >= fare && fare > 0 ? "Paid" : paidAmount > 0 ? "Partial" : "Unpaid";

      const createdTrip = await TripModel.create({
        tripCode: String(t.tripCode).trim(),
        fromDate: String(t.fromDate),
        toDate: String(t.toDate),
        days: Math.max(1, Number(t.days) || 1),
        vehicleId: mappedVeh,
        vehiclePlate: String(t.vehiclePlate || "").trim().toUpperCase(),
        vehicleModel: String(t.vehicleModel || ""),
        driverId: mappedDrv,
        driverName: String(t.driverName || ""),
        route: String(t.route || ""),
        fare,
        payeeName: String(t.payeeName).trim(),
        contactNumber: String(t.contactNumber || ""),
        remarks: String(t.remarks || ""),
        payments,
        paidAmount,
        balanceDue,
        paymentStatus,
        createdBy: String(t.createdBy || auth.user.name),
      });
      if (t.id) tripIdMap.set(String(t.id), createdTrip._id);
      tripByCode.set(String(t.tripCode).trim(), createdTrip._id);
    }

    for (const e of data.expenses) {
      if (!e?.voucherNo || !VMS_DATE_REGEX.test(String(e?.date || ""))) continue;
      const mappedVeh =
        (e.vehicleId && vehicleIdMap.get(String(e.vehicleId))) || null;
      const mappedDrv =
        (e.driverId && driverIdMap.get(String(e.driverId))) || null;
      const mappedAcc =
        (e.accountId && accountIdMap.get(String(e.accountId))) || null;
      const mappedTrip =
        (e.tripId && tripIdMap.get(String(e.tripId))) ||
        (e.tripCode && tripByCode.get(String(e.tripCode).trim())) ||
        null;

      const validCategories = [
        "Oil/Fuel",
        "Maintenance",
        "Salary",
        "Advance",
        "Other",
      ] as const;
      const category = (validCategories as readonly string[]).includes(
        String(e.category)
      )
        ? (String(e.category) as (typeof validCategories)[number])
        : "Other";
      const paymentMethod = "Bank";

      await VehicleExpenseModel.create({
        voucherNo: String(e.voucherNo).trim(),
        date: String(e.date),
        category,
        vehicleId: mappedVeh,
        vehiclePlate: String(e.vehiclePlate || ""),
        driverId: mappedDrv,
        driverName: String(e.driverName || ""),
        amount: Math.max(0.01, Number(e.amount) || 0),
        paymentMethod,
        accountId: mappedAcc,
        accountName: String(e.accountName || ""),
        odometer: typeof e.odometer === "number" ? e.odometer : null,
        previousOdometer:
          typeof e.previousOdometer === "number" ? e.previousOdometer : null,
        fuelLiters: typeof e.fuelLiters === "number" ? e.fuelLiters : null,
        computedMileage:
          typeof e.computedMileage === "number" ? e.computedMileage : null,
        mileageAlert: Boolean(e.mileageAlert),
        billPhoto:
          typeof e.billPhoto === "string" &&
          e.billPhoto.length <= 2_500_000 &&
          SAFE_IMAGE_DATA_URL_REGEX.test(e.billPhoto)
            ? e.billPhoto
            : "",
        remarks: String(e.remarks || ""),
        tripId: mappedTrip,
        tripCode: mappedTrip ? String(e.tripCode || "").trim() : "",
        createdBy: String(e.createdBy || auth.user.name),
      });
    }

    if (data.settings && typeof data.settings === "object") {
      await VehicleSettingsModel.findOneAndUpdate(
        { key: "default" },
        {
          $set: {
            companyName: String(
              data.settings.companyName || "Best Mid-West Tours & Travels Pvt. Ltd"
            ),
            companyTagline: String(
              data.settings.companyTagline ||
                "Fleet Operations & Vehicle Accounting System"
            ),
            address: String(data.settings.address || ""),
            phone: String(data.settings.phone || ""),
            panNumber: String(data.settings.panNumber || ""),
            expiryWarningDays: Number(data.settings.expiryWarningDays) || 30,
            expiryUrgentDays: Number(data.settings.expiryUrgentDays) || 15,
            overdueTripDays: Number(data.settings.overdueTripDays) || 7,
          },
        },
        { upsert: true }
      );
    }

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "BACKUP",
      module: "Backup",
      summary: `Restored VMS JSON backup (${data.vehicles.length} vehicles, ${data.trips.length} trips, ${data.expenses.length} expenses)`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/vehicle/backup error:", err);
    return NextResponse.json({ error: "VMS restore failed." }, { status: 500 });
  }
}
