import mongoose, { Connection, Model, Schema } from "mongoose";
import {
  DriverItem,
  TripItem,
  TripPaymentRecord,
  VehicleAuditLog,
  VehicleExpenseItem,
  VehicleItem,
  VehiclePaymentAccount,
  VehicleSettings,
} from "@/types/vehicle";

// ==================== PAYMENT ACCOUNT ====================
export interface IVehicleAccountDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
  methodType: string;
  accountNumber: string;
  openingBalance: number;
  isDefault: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const VehicleAccountSchema = new Schema<IVehicleAccountDoc>(
  {
    name: { type: String, required: true, trim: true },
    methodType: {
      type: String,
      enum: ["Bank", "Cash", "Bank Transfer", "QR/Wallet", "Cheque"],
      default: "Bank",
    },
    accountNumber: { type: String, default: "", trim: true },
    openingBalance: { type: Number, default: 0, min: 0 },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// ==================== VEHICLE ====================
export interface IVehicleDoc {
  _id: mongoose.Types.ObjectId;
  plateNumber: string;
  modelType: string;
  seatingCapacity: number;
  status: "Active" | "In Maintenance" | "Inactive";
  currentOdometer: number;
  insuranceExpiry: string;
  taxBluebookExpiry: string;
  routePermitExpiry: string;
  fitnessExpiry: string;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const VehicleSchema = new Schema<IVehicleDoc>(
  {
    plateNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    modelType: { type: String, required: true, trim: true },
    seatingCapacity: { type: Number, default: 4, min: 1 },
    status: {
      type: String,
      enum: ["Active", "In Maintenance", "Inactive"],
      default: "Active",
    },
    currentOdometer: { type: Number, default: 0, min: 0 },
    insuranceExpiry: { type: String, default: "" },
    taxBluebookExpiry: { type: String, default: "" },
    routePermitExpiry: { type: String, default: "" },
    fitnessExpiry: { type: String, default: "" },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

// ==================== DRIVER ====================
export interface IDriverDoc {
  _id: mongoose.Types.ObjectId;
  fullName: string;
  phone: string;
  licenseNumber: string;
  licenseExpiry: string;
  defaultVehicleId: mongoose.Types.ObjectId | null;
  defaultVehiclePlate: string;
  salaryRate: number;
  allowanceRate: number;
  status: "Active" | "Inactive";
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const DriverSchema = new Schema<IDriverDoc>(
  {
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, default: "", trim: true },
    licenseNumber: { type: String, default: "", trim: true },
    licenseExpiry: { type: String, default: "" },
    defaultVehicleId: {
      type: Schema.Types.ObjectId,
      ref: "VmsVehicle",
      default: null,
    },
    defaultVehiclePlate: { type: String, default: "", trim: true },
    salaryRate: { type: Number, default: 0, min: 0 },
    allowanceRate: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

// ==================== TRIP ====================
export interface ITripPaymentSubdoc {
  _id: mongoose.Types.ObjectId;
  amount: number;
  paidDate: string;
  paymentMethod: string;
  accountId: mongoose.Types.ObjectId | null;
  accountName: string;
  referenceNo: string;
  remarks: string;
  createdAt: Date;
}

const TripPaymentSubSchema = new Schema<ITripPaymentSubdoc>(
  {
    amount: { type: Number, required: true, min: 0.01 },
    paidDate: { type: String, required: true },
    paymentMethod: {
      type: String,
      enum: ["Bank", "Cash", "Bank Transfer", "QR/Wallet", "Cheque"],
      default: "Bank",
    },
    accountId: { type: Schema.Types.ObjectId, default: null },
    accountName: { type: String, default: "", trim: true },
    referenceNo: { type: String, default: "", trim: true },
    remarks: { type: String, default: "", trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

export interface ITripDoc {
  _id: mongoose.Types.ObjectId;
  tripCode: string;
  fromDate: string;
  toDate: string;
  days: number;
  vehicleId: mongoose.Types.ObjectId;
  vehiclePlate: string;
  vehicleModel: string;
  driverId: mongoose.Types.ObjectId | null;
  driverName: string;
  route: string;
  fare: number;
  payeeName: string;
  contactNumber: string;
  remarks: string;
  payments: ITripPaymentSubdoc[];
  paidAmount: number;
  balanceDue: number;
  paymentStatus: "Unpaid" | "Partial" | "Paid";
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const TripSchema = new Schema<ITripDoc>(
  {
    tripCode: { type: String, required: true, unique: true, trim: true },
    fromDate: { type: String, required: true, index: true },
    toDate: { type: String, required: true, index: true },
    days: { type: Number, required: true, min: 1 },
    vehicleId: {
      type: Schema.Types.ObjectId,
      ref: "VmsVehicle",
      required: true,
      index: true,
    },
    vehiclePlate: { type: String, required: true, trim: true },
    vehicleModel: { type: String, default: "", trim: true },
    driverId: {
      type: Schema.Types.ObjectId,
      ref: "VmsDriver",
      default: null,
      index: true,
    },
    driverName: { type: String, default: "", trim: true },
    route: { type: String, default: "", trim: true },
    fare: { type: Number, required: true, min: 0 },
    payeeName: { type: String, required: true, trim: true },
    contactNumber: { type: String, default: "", trim: true },
    remarks: { type: String, default: "", trim: true },
    payments: { type: [TripPaymentSubSchema], default: [] },
    paidAmount: { type: Number, default: 0, min: 0 },
    balanceDue: { type: Number, default: 0, min: 0 },
    paymentStatus: {
      type: String,
      enum: ["Unpaid", "Partial", "Paid"],
      default: "Unpaid",
      index: true,
    },
    createdBy: { type: String, default: "Admin", trim: true },
  },
  { timestamps: true }
);

// ==================== EXPENSE & SALARY ====================
export interface IVehicleExpenseDoc {
  _id: mongoose.Types.ObjectId;
  voucherNo: string;
  date: string;
  category: "Oil/Fuel" | "Maintenance" | "Salary" | "Advance" | "Other";
  vehicleId: mongoose.Types.ObjectId | null;
  vehiclePlate: string;
  driverId: mongoose.Types.ObjectId | null;
  driverName: string;
  amount: number;
  paymentMethod: string;
  accountId: mongoose.Types.ObjectId | null;
  accountName: string;
  odometer: number | null;
  previousOdometer: number | null;
  fuelLiters: number | null;
  computedMileage: number | null;
  mileageAlert: boolean;
  billPhoto: string;
  remarks: string;
  tripId?: mongoose.Types.ObjectId | null;
  tripCode?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const VehicleExpenseSchema = new Schema<IVehicleExpenseDoc>(
  {
    voucherNo: { type: String, required: true, unique: true, trim: true },
    date: { type: String, required: true, index: true },
    category: {
      type: String,
      enum: ["Oil/Fuel", "Maintenance", "Salary", "Advance", "Other"],
      required: true,
      index: true,
    },
    vehicleId: {
      type: Schema.Types.ObjectId,
      ref: "VmsVehicle",
      default: null,
      index: true,
    },
    vehiclePlate: { type: String, default: "", trim: true },
    driverId: {
      type: Schema.Types.ObjectId,
      ref: "VmsDriver",
      default: null,
      index: true,
    },
    driverName: { type: String, default: "", trim: true },
    amount: { type: Number, required: true, min: 0.01 },
    paymentMethod: {
      type: String,
      enum: ["Bank", "Cash", "Bank Transfer", "QR/Wallet", "Cheque"],
      default: "Bank",
    },
    accountId: { type: Schema.Types.ObjectId, default: null },
    accountName: { type: String, default: "", trim: true },
    odometer: { type: Number, default: null },
    previousOdometer: { type: Number, default: null },
    fuelLiters: { type: Number, default: null },
    computedMileage: { type: Number, default: null },
    mileageAlert: { type: Boolean, default: false },
    billPhoto: { type: String, default: "" },
    remarks: { type: String, default: "", trim: true },
    tripId: {
      type: Schema.Types.ObjectId,
      ref: "VmsTrip",
      default: null,
      index: true,
    },
    tripCode: { type: String, default: "", trim: true },
    createdBy: { type: String, default: "Admin", trim: true },
  },
  { timestamps: true }
);

// ==================== SETTINGS ====================
export interface IVehicleSettingsDoc {
  _id: mongoose.Types.ObjectId;
  key: string;
  companyName: string;
  companyTagline: string;
  address: string;
  phone: string;
  panNumber: string;
  expiryWarningDays: number;
  expiryUrgentDays: number;
  overdueTripDays: number;
}

const VehicleSettingsSchema = new Schema<IVehicleSettingsDoc>({
  key: { type: String, required: true, unique: true, default: "default" },
  companyName: {
    type: String,
    default: "Best Mid-West Tours & Travels Pvt. Ltd",
  },
  companyTagline: {
    type: String,
    default: "Fleet Operations & Vehicle Accounting System",
  },
  address: { type: String, default: "" },
  phone: { type: String, default: "" },
  panNumber: { type: String, default: "" },
  expiryWarningDays: { type: Number, default: 30 },
  expiryUrgentDays: { type: Number, default: 15 },
  overdueTripDays: { type: Number, default: 7 },
});

// ==================== AUDIT LOG ====================
export interface IVehicleAuditLogDoc {
  _id: mongoose.Types.ObjectId;
  timestamp: Date;
  user: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "PAYMENT" | "BACKUP" | "SETTINGS";
  module: string;
  summary: string;
}

const VehicleAuditLogSchema = new Schema<IVehicleAuditLogDoc>({
  timestamp: { type: Date, default: Date.now, index: true },
  user: { type: String, required: true },
  action: {
    type: String,
    enum: ["CREATE", "UPDATE", "DELETE", "PAYMENT", "BACKUP", "SETTINGS"],
    required: true,
  },
  module: { type: String, required: true },
  summary: { type: String, required: true },
});

// ==================== COUNTER ====================
export interface IVehicleCounterDoc {
  _id: string;
  seq: number;
}

const VehicleCounterSchema = new Schema<IVehicleCounterDoc>({
  _id: { type: String, required: true },
  seq: { type: Number, required: true, default: 0 },
});

// ==================== MODEL REGISTRY ON ISOLATED `vms_*` COLLECTIONS ====================
export function getVehicleModels(conn: Connection) {
  const VehicleAccountModel: Model<IVehicleAccountDoc> =
    (conn.models.VmsAccount as Model<IVehicleAccountDoc>) ||
    conn.model<IVehicleAccountDoc>("VmsAccount", VehicleAccountSchema, "vms_accounts");

  const VehicleModel: Model<IVehicleDoc> =
    (conn.models.VmsVehicle as Model<IVehicleDoc>) ||
    conn.model<IVehicleDoc>("VmsVehicle", VehicleSchema, "vms_vehicles");

  const DriverModel: Model<IDriverDoc> =
    (conn.models.VmsDriver as Model<IDriverDoc>) ||
    conn.model<IDriverDoc>("VmsDriver", DriverSchema, "vms_drivers");

  const TripModel: Model<ITripDoc> =
    (conn.models.VmsTrip as Model<ITripDoc>) ||
    conn.model<ITripDoc>("VmsTrip", TripSchema, "vms_trips");

  if (conn.models.VmsExpense && !conn.models.VmsExpense.schema.path("tripId")) {
    conn.deleteModel("VmsExpense");
  }
  const VehicleExpenseModel: Model<IVehicleExpenseDoc> =
    (conn.models.VmsExpense as Model<IVehicleExpenseDoc>) ||
    conn.model<IVehicleExpenseDoc>("VmsExpense", VehicleExpenseSchema, "vms_expenses");

  const VehicleSettingsModel: Model<IVehicleSettingsDoc> =
    (conn.models.VmsSettings as Model<IVehicleSettingsDoc>) ||
    conn.model<IVehicleSettingsDoc>("VmsSettings", VehicleSettingsSchema, "vms_settings");

  const VehicleAuditLogModel: Model<IVehicleAuditLogDoc> =
    (conn.models.VmsAuditLog as Model<IVehicleAuditLogDoc>) ||
    conn.model<IVehicleAuditLogDoc>("VmsAuditLog", VehicleAuditLogSchema, "vms_audit_logs");

  const VehicleCounterModel: Model<IVehicleCounterDoc> =
    (conn.models.VmsCounter as Model<IVehicleCounterDoc>) ||
    conn.model<IVehicleCounterDoc>("VmsCounter", VehicleCounterSchema, "vms_counters");

  return {
    VehicleAccountModel,
    VehicleModel,
    DriverModel,
    TripModel,
    VehicleExpenseModel,
    VehicleSettingsModel,
    VehicleAuditLogModel,
    VehicleCounterModel,
  };
}

export async function generateNextVehicleCode(
  conn: Connection,
  counterKey: "tripCode" | "expenseVoucher",
  prefix: "TRP" | "EXP"
): Promise<string> {
  const { VehicleCounterModel, TripModel, VehicleExpenseModel } =
    getVehicleModels(conn);

  const existing = await VehicleCounterModel.findById(counterKey).lean();
  if (!existing) {
    let maxSeq = 0;
    const regex = new RegExp(`^${prefix}-(\\d+)$`, "i");
    if (counterKey === "tripCode") {
      const trips = await TripModel.find({}, { tripCode: 1 }).lean();
      for (const t of trips) {
        const m = regex.exec(t.tripCode || "");
        if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
      }
    } else {
      const exps = await VehicleExpenseModel.find({}, { voucherNo: 1 }).lean();
      for (const e of exps) {
        const m = regex.exec(e.voucherNo || "");
        if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
      }
    }
    await VehicleCounterModel.findByIdAndUpdate(
      counterKey,
      { $setOnInsert: { seq: maxSeq } },
      { upsert: true }
    );
  }

  const counter = await VehicleCounterModel.findByIdAndUpdate(
    counterKey,
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" }
  ).lean();

  const nextSeq = counter?.seq ?? 1;
  return `${prefix}-${String(nextSeq).padStart(4, "0")}`;
}

// ==================== SERIALIZERS ====================
export function toVehicleAccountDTO(doc: IVehicleAccountDoc): VehiclePaymentAccount {
  return {
    id: doc._id.toString(),
    name: doc.name,
    methodType: "Bank",
    accountNumber: doc.accountNumber || "",
    openingBalance: doc.openingBalance || 0,
    isDefault: Boolean(doc.isDefault),
    isActive: doc.isActive !== false,
  };
}

export function toVehicleDTO(doc: IVehicleDoc): VehicleItem {
  return {
    id: doc._id.toString(),
    plateNumber: doc.plateNumber,
    modelType: doc.modelType,
    seatingCapacity: doc.seatingCapacity || 4,
    status: doc.status || "Active",
    currentOdometer: doc.currentOdometer || 0,
    insuranceExpiry: doc.insuranceExpiry || "",
    taxBluebookExpiry: doc.taxBluebookExpiry || "",
    routePermitExpiry: doc.routePermitExpiry || "",
    fitnessExpiry: doc.fitnessExpiry || "",
    notes: doc.notes || "",
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export function toDriverDTO(doc: IDriverDoc): DriverItem {
  return {
    id: doc._id.toString(),
    fullName: doc.fullName,
    phone: doc.phone || "",
    licenseNumber: doc.licenseNumber || "",
    licenseExpiry: doc.licenseExpiry || "",
    defaultVehicleId: doc.defaultVehicleId ? doc.defaultVehicleId.toString() : "",
    defaultVehiclePlate: doc.defaultVehiclePlate || "",
    salaryRate: doc.salaryRate || 0,
    allowanceRate: doc.allowanceRate || 0,
    status: doc.status || "Active",
    notes: doc.notes || "",
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export function toTripPaymentDTO(p: ITripPaymentSubdoc): TripPaymentRecord {
  return {
    id: p._id.toString(),
    amount: p.amount,
    paidDate: p.paidDate,
    paymentMethod: "Bank",
    accountId: p.accountId ? p.accountId.toString() : "",
    accountName: p.accountName || "",
    referenceNo: p.referenceNo || "",
    remarks: p.remarks || "",
    createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : new Date().toISOString(),
  };
}

export function toTripDTO(doc: ITripDoc): TripItem {
  const payments = (doc.payments || []).map(toTripPaymentDTO);
  const paidAmount = Math.round(payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
  const balanceDue = Math.max(0, Math.round((doc.fare - paidAmount) * 100) / 100);
  const paymentStatus =
    paidAmount >= doc.fare && doc.fare > 0
      ? "Paid"
      : paidAmount > 0
      ? "Partial"
      : "Unpaid";

  return {
    id: doc._id.toString(),
    tripCode: doc.tripCode,
    fromDate: doc.fromDate,
    toDate: doc.toDate,
    days: doc.days || 1,
    vehicleId: doc.vehicleId.toString(),
    vehiclePlate: doc.vehiclePlate,
    vehicleModel: doc.vehicleModel || "",
    driverId: doc.driverId ? doc.driverId.toString() : "",
    driverName: doc.driverName || "",
    route: doc.route || "",
    fare: doc.fare,
    payeeName: doc.payeeName,
    contactNumber: doc.contactNumber || "",
    remarks: doc.remarks || "",
    payments,
    paidAmount,
    balanceDue,
    paymentStatus,
    createdBy: doc.createdBy || "Admin",
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export function toVehicleExpenseDTO(doc: IVehicleExpenseDoc): VehicleExpenseItem {
  return {
    id: doc._id.toString(),
    voucherNo: doc.voucherNo,
    date: doc.date,
    category: doc.category,
    vehicleId: doc.vehicleId ? doc.vehicleId.toString() : "",
    vehiclePlate: doc.vehiclePlate || "",
    driverId: doc.driverId ? doc.driverId.toString() : "",
    driverName: doc.driverName || "",
    amount: doc.amount,
    paymentMethod: "Bank",
    accountId: doc.accountId ? doc.accountId.toString() : "",
    accountName: doc.accountName || "",
    odometer: doc.odometer === undefined ? null : doc.odometer,
    previousOdometer: doc.previousOdometer === undefined ? null : doc.previousOdometer,
    fuelLiters: doc.fuelLiters === undefined ? null : doc.fuelLiters,
    computedMileage: doc.computedMileage === undefined ? null : doc.computedMileage,
    mileageAlert: Boolean(doc.mileageAlert),
    billPhoto: doc.billPhoto || "",
    remarks: doc.remarks || "",
    tripId: doc.tripId ? doc.tripId.toString() : "",
    tripCode: doc.tripCode || "",
    createdBy: doc.createdBy || "Admin",
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export function toVehicleSettingsDTO(doc: IVehicleSettingsDoc | null): VehicleSettings {
  return {
    companyName: doc?.companyName || "Best Mid-West Tours & Travels Pvt. Ltd",
    companyTagline: doc?.companyTagline || "Fleet Operations & Vehicle Accounting System",
    address: doc?.address || "",
    phone: doc?.phone || "",
    panNumber: doc?.panNumber || "",
    expiryWarningDays: doc?.expiryWarningDays ?? 30,
    expiryUrgentDays: doc?.expiryUrgentDays ?? 15,
    overdueTripDays: doc?.overdueTripDays ?? 7,
  };
}

export function toVehicleAuditLogDTO(doc: IVehicleAuditLogDoc): VehicleAuditLog {
  return {
    id: doc._id.toString(),
    timestamp: new Date(doc.timestamp).toISOString(),
    user: doc.user,
    action: doc.action,
    module: doc.module,
    summary: doc.summary,
  };
}
