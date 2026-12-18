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
import { VehicleStoreState } from "@/types/vehicle";

let seededThisProcess = false;

export async function ensureVehicleSeeded(): Promise<void> {
  const conn = await connectVehicleDB();
  if (seededThisProcess) return;

  const { VehicleSettingsModel, VehicleAccountModel } = getVehicleModels(conn);

  await VehicleSettingsModel.findOneAndUpdate(
    { key: "default" },
    {
      $setOnInsert: {
        key: "default",
        companyName: "Best Mid-West Tours & Travels Pvt. Ltd",
        companyTagline: "Fleet Operations & Vehicle Accounting System",
        address: "",
        phone: "",
        panNumber: "",
        expiryWarningDays: 30,
        expiryUrgentDays: 15,
        overdueTripDays: 7,
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  // Clean up legacy non-bank default accounts (Cash Counter / QR) if they exist, and ensure a default Bank account exists
  await Promise.all([
    VehicleAccountModel.updateMany(
      { name: "Cash Counter" },
      { $set: { isActive: false, isDefault: false } }
    ),
    VehicleAccountModel.updateMany(
      { name: "QR / Digital Wallet" },
      { $set: { isActive: false, isDefault: false } }
    ),
  ]);

  const activeBankCount = await VehicleAccountModel.countDocuments({ isActive: true });
  if (activeBankCount === 0) {
    await VehicleAccountModel.create({
      name: "Primary Bank Account",
      methodType: "Bank",
      accountNumber: "",
      openingBalance: 0,
      isDefault: true,
      isActive: true,
    });
  }

  seededThisProcess = true;
}

export async function loadVehicleBootstrapState(): Promise<VehicleStoreState> {
  await ensureVehicleSeeded();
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
    VehicleModel.find({}).sort({ plateNumber: 1 }).lean(),
    DriverModel.find({}).sort({ fullName: 1 }).lean(),
    TripModel.find({}).sort({ fromDate: -1, createdAt: -1 }).lean(),
    VehicleExpenseModel.find({}).sort({ date: -1, createdAt: -1 }).lean(),
    VehicleAccountModel.find({ isActive: true })
      .sort({ isDefault: -1, createdAt: 1 })
      .lean(),
    VehicleSettingsModel.findOne({ key: "default" }).lean(),
    VehicleAuditLogModel.find({}).sort({ timestamp: -1 }).limit(150).lean(),
  ]);

  return {
    vehicles: vehicles.map(toVehicleDTO),
    drivers: drivers.map(toDriverDTO),
    trips: trips.map(toTripDTO),
    expenses: expenses.map(toVehicleExpenseDTO),
    accounts: accounts.map(toVehicleAccountDTO),
    settings: toVehicleSettingsDTO(settingsDoc),
    auditLogs: auditLogs.map(toVehicleAuditLogDTO),
  };
}
