import mongoose, { Model, Schema } from "mongoose";
import {
  AppSettings,
  AuditLogEntry,
  BankAccount,
  DailyCashClosing,
  LocationItem,
  StaffMember,
  SystemBalanceEntry,
  Ticket,
  Transaction,
} from "@/types";

// ==================== USER ====================
export interface IUserDoc {
  _id: mongoose.Types.ObjectId;
  email: string;
  passwordHash: string;
  name: string;
  role: "Admin";
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUserDoc>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true, select: false },
    name: { type: String, required: true, trim: true },
    role: { type: String, enum: ["Admin"], default: "Admin" },
  },
  { timestamps: true }
);

export const UserModel: Model<IUserDoc> =
  (mongoose.models.User as Model<IUserDoc>) ||
  mongoose.model<IUserDoc>("User", UserSchema);

// ==================== STAFF DIRECTORY ====================
export interface IStaffDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
  designation: string;
  phone: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const StaffSchema = new Schema<IStaffDoc>(
  {
    name: { type: String, required: true, trim: true },
    designation: { type: String, default: "Booking Staff", trim: true },
    phone: { type: String, default: "", trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const StaffModel: Model<IStaffDoc> =
  (mongoose.models.Staff as Model<IStaffDoc>) ||
  mongoose.model<IStaffDoc>("Staff", StaffSchema);

// ==================== LOCATIONS / DESTINATIONS DIRECTORY ====================
export interface ILocationDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
  code: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const LocationSchema = new Schema<ILocationDoc>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, default: "", uppercase: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const LocationModel: Model<ILocationDoc> =
  (mongoose.models.Location as Model<ILocationDoc>) ||
  mongoose.model<ILocationDoc>("Location", LocationSchema);

// ==================== BANK / WALLET ACCOUNTS ====================
export interface IBankAccountDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
  accountType: "Bank" | "eSewa" | "Khalti" | "Wallet";
  accountNumber: string;
  branchOrProvider: string;
  openingBalance: number;
  openingDate: string;
  isDefault: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BankAccountSchema = new Schema<IBankAccountDoc>(
  {
    name: { type: String, required: true, trim: true },
    accountType: {
      type: String,
      enum: ["Bank", "eSewa", "Khalti", "Wallet"],
      default: "Bank",
    },
    accountNumber: { type: String, required: true, trim: true },
    branchOrProvider: { type: String, default: "", trim: true },
    openingBalance: { type: Number, required: true, default: 0, min: 0 },
    openingDate: { type: String, required: true },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const BankAccountModel: Model<IBankAccountDoc> =
  (mongoose.models.BankAccount as Model<IBankAccountDoc>) ||
  mongoose.model<IBankAccountDoc>("BankAccount", BankAccountSchema);

// ==================== TICKET ====================
export interface ITicketDoc {
  _id: mongoose.Types.ObjectId;
  dateOfBooking: string;
  ticketNumber: string;
  customerName: string;
  fromLocation: string;
  toLocation: string;
  rate: number;
  paidAmount: number;
  refundAmount: number;
  refundDate?: string;
  whoBooked: string;
  paymentStatus: "Paid" | "Pending" | "Partially Paid" | "Refund";
  paymentMethod: "Cash" | "Bank Transfer" | "QR Payment" | "eSewa" | "None";
  bankAccountId?: mongoose.Types.ObjectId | null;
  bankAccountName?: string;
  dateOfPayment: string;
  payingName: string;
  contactNumber: string;
  whoReceivedPayment: string;
  remarks: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const TicketSchema = new Schema<ITicketDoc>(
  {
    dateOfBooking: { type: String, required: true, index: true },
    ticketNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: /^\d{6,15}$/,
    },
    customerName: { type: String, required: true, trim: true },
    fromLocation: { type: String, required: true, trim: true },
    toLocation: { type: String, required: true, trim: true },
    rate: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, required: true, default: 0, min: 0 },
    refundAmount: { type: Number, required: true, default: 0, min: 0 },
    refundDate: { type: String, default: "" },
    whoBooked: { type: String, required: true, trim: true },
    paymentStatus: {
      type: String,
      enum: ["Paid", "Pending", "Partially Paid", "Refund"],
      required: true,
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: ["Cash", "Bank Transfer", "QR Payment", "eSewa", "None"],
      required: true,
      default: "None",
    },
    bankAccountId: {
      type: Schema.Types.ObjectId,
      ref: "BankAccount",
      default: null,
    },
    bankAccountName: { type: String, default: "" },
    dateOfPayment: { type: String, default: "" },
    payingName: { type: String, default: "", trim: true },
    contactNumber: { type: String, default: "", trim: true },
    whoReceivedPayment: { type: String, default: "", trim: true },
    remarks: { type: String, default: "", trim: true },
    createdBy: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

export const TicketModel: Model<ITicketDoc> =
  (mongoose.models.Ticket as Model<ITicketDoc>) ||
  mongoose.model<ITicketDoc>("Ticket", TicketSchema);

// ==================== TRANSACTION (LEDGER) ====================
export interface ITransactionDoc {
  _id: mongoose.Types.ObjectId;
  voucherNo: string;
  date: string;
  ledger: "Cash" | "Bank" | "Transfer";
  type:
    | "Cash In"
    | "Cash Out"
    | "Bank Deposit"
    | "Bank Withdrawal"
    | "Cash to Bank Transfer";
  category:
    | "Ticket Payment"
    | "Cash Deposit to Bank"
    | "Office Expense"
    | "Vehicle Expense"
    | "Fuel Expense"
    | "Employee Salary"
    | "Customer Refund"
    | "Other Income"
    | "Other Expense";
  amount: number;
  remarks: string;
  personName: string;
  recordedBy: string;
  referenceNo?: string;
  ticketId?: mongoose.Types.ObjectId | null;
  bankAccountId?: mongoose.Types.ObjectId | null;
  bankAccountName?: string;
  paymentMethod?: "Cash" | "Bank Transfer" | "QR Payment" | "eSewa" | "None";
  isAutoGenerated: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const TransactionSchema = new Schema<ITransactionDoc>(
  {
    voucherNo: { type: String, required: true, trim: true },
    date: { type: String, required: true, index: true },
    ledger: {
      type: String,
      enum: ["Cash", "Bank", "Transfer"],
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        "Cash In",
        "Cash Out",
        "Bank Deposit",
        "Bank Withdrawal",
        "Cash to Bank Transfer",
      ],
      required: true,
      index: true,
    },
    category: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0.01 },
    remarks: { type: String, required: true, trim: true },
    personName: { type: String, required: true, trim: true },
    recordedBy: { type: String, required: true, trim: true },
    referenceNo: { type: String, default: "", trim: true },
    ticketId: {
      type: Schema.Types.ObjectId,
      ref: "Ticket",
      default: null,
      index: true,
    },
    bankAccountId: {
      type: Schema.Types.ObjectId,
      ref: "BankAccount",
      default: null,
      index: true,
    },
    bankAccountName: { type: String, default: "" },
    paymentMethod: {
      type: String,
      enum: ["Cash", "Bank Transfer", "QR Payment", "eSewa", "None"],
      default: "Cash",
    },
    isAutoGenerated: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const TransactionModel: Model<ITransactionDoc> =
  (mongoose.models.Transaction as Model<ITransactionDoc>) ||
  mongoose.model<ITransactionDoc>("Transaction", TransactionSchema);

// ==================== MANUAL SYSTEM BALANCE ====================
export interface ISystemBalanceDoc {
  _id: mongoose.Types.ObjectId;
  date: string;
  amount: number;
  remarks: string;
  enteredBy: string;
  enteredAt: Date;
  editHistory: Array<{
    editedAt: Date;
    editedBy: string;
    previousAmount: number;
    newAmount: number;
    note: string;
  }>;
}

const SystemBalanceSchema = new Schema<ISystemBalanceDoc>(
  {
    date: { type: String, required: true, unique: true },
    amount: { type: Number, required: true, min: 0 },
    remarks: { type: String, default: "", trim: true },
    enteredBy: { type: String, required: true, trim: true },
    enteredAt: { type: Date, default: Date.now },
    editHistory: [
      {
        editedAt: { type: Date, default: Date.now },
        editedBy: { type: String, required: true },
        previousAmount: { type: Number, required: true },
        newAmount: { type: Number, required: true },
        note: { type: String, required: true },
      },
    ],
  },
  { timestamps: true }
);

export const SystemBalanceModel: Model<ISystemBalanceDoc> =
  (mongoose.models.SystemBalance as Model<ISystemBalanceDoc>) ||
  mongoose.model<ISystemBalanceDoc>("SystemBalance", SystemBalanceSchema);

// ==================== DAILY CASH CLOSING ====================
export interface IDailyCashClosingDoc {
  _id: mongoose.Types.ObjectId;
  date: string;
  openingCash: number;
  actualClosingCash: number | null;
  remarks: string;
  closedBy?: string;
  closedAt?: Date | null;
  isLocked?: boolean;
}

const DailyCashClosingSchema = new Schema<IDailyCashClosingDoc>(
  {
    date: { type: String, required: true, unique: true },
    openingCash: { type: Number, required: true, min: 0 },
    actualClosingCash: { type: Number, default: null },
    remarks: { type: String, default: "", trim: true },
    closedBy: { type: String, default: "" },
    closedAt: { type: Date, default: null },
    isLocked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const DailyCashClosingModel: Model<IDailyCashClosingDoc> =
  (mongoose.models.DailyCashClosing as Model<IDailyCashClosingDoc>) ||
  mongoose.model<IDailyCashClosingDoc>("DailyCashClosing", DailyCashClosingSchema);

// ==================== AUDIT LOG ====================
export interface IAuditLogDoc {
  _id: mongoose.Types.ObjectId;
  timestamp: Date;
  user: string;
  role: string;
  action:
    | "CREATE"
    | "UPDATE"
    | "DELETE"
    | "PAYMENT"
    | "REFUND"
    | "CLOSING"
    | "SETTINGS"
    | "AUTH";
  module: string;
  summary: string;
}

const AuditLogSchema = new Schema<IAuditLogDoc>({
  timestamp: { type: Date, default: Date.now, index: true },
  user: { type: String, required: true },
  role: { type: String, default: "Admin" },
  action: {
    type: String,
    enum: [
      "CREATE",
      "UPDATE",
      "DELETE",
      "PAYMENT",
      "REFUND",
      "CLOSING",
      "SETTINGS",
      "AUTH",
    ],
    required: true,
  },
  module: { type: String, required: true },
  summary: { type: String, required: true },
});

export const AuditLogModel: Model<IAuditLogDoc> =
  (mongoose.models.AuditLog as Model<IAuditLogDoc>) ||
  mongoose.model<IAuditLogDoc>("AuditLog", AuditLogSchema);

// ==================== APP SETTINGS ====================
export interface IAppSettingsDoc {
  _id: mongoose.Types.ObjectId;
  key: string;
  companyName: string;
  companyTagline: string;
  address?: string;
  phone?: string;
  panNumber?: string;
}

const AppSettingsSchema = new Schema<IAppSettingsDoc>({
  key: { type: String, required: true, unique: true, default: "default" },
  companyName: {
    type: String,
    default: "Best Mid-West Tours & Travels Pvt. Ltd",
  },
  companyTagline: {
    type: String,
    default: "Ticket Sales, Payment & Daily Cash Ledger System",
  },
  address: { type: String, default: "" },
  phone: { type: String, default: "" },
  panNumber: { type: String, default: "" },
});

export const AppSettingsModel: Model<IAppSettingsDoc> =
  (mongoose.models.AppSettings as Model<IAppSettingsDoc>) ||
  mongoose.model<IAppSettingsDoc>("AppSettings", AppSettingsSchema);

// ==================== PERSISTENT LOGIN RATE LIMIT ====================
export interface ILoginAttemptDoc {
  _id: mongoose.Types.ObjectId;
  key: string;
  count: number;
  expiresAt: Date;
}

const LoginAttemptSchema = new Schema<ILoginAttemptDoc>({
  key: { type: String, required: true, unique: true },
  count: { type: Number, required: true, default: 1 },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

export const LoginAttemptModel: Model<ILoginAttemptDoc> =
  (mongoose.models.LoginAttempt as Model<ILoginAttemptDoc>) ||
  mongoose.model<ILoginAttemptDoc>("LoginAttempt", LoginAttemptSchema);

// ==================== ATOMIC SEQUENCE COUNTER ====================
export interface ICounterDoc {
  _id: string;
  seq: number;
}

const CounterSchema = new Schema<ICounterDoc>({
  _id: { type: String, required: true },
  seq: { type: Number, required: true, default: 0 },
});

export const CounterModel: Model<ICounterDoc> =
  (mongoose.models.Counter as Model<ICounterDoc>) ||
  mongoose.model<ICounterDoc>("Counter", CounterSchema);

// ==================== SERIALIZERS ====================
export function toStaffDTO(doc: IStaffDoc): StaffMember {
  return {
    id: doc._id.toString(),
    name: doc.name,
    designation: doc.designation || "Booking Staff",
    phone: doc.phone || "",
    isActive: doc.isActive !== false,
  };
}

export function toLocationDTO(doc: ILocationDoc): LocationItem {
  return {
    id: doc._id.toString(),
    name: doc.name,
    code: doc.code || "",
    isActive: doc.isActive !== false,
  };
}

export function toBankAccountDTO(doc: IBankAccountDoc): BankAccount {
  return {
    id: doc._id.toString(),
    name: doc.name,
    accountType: doc.accountType,
    accountNumber: doc.accountNumber,
    branchOrProvider: doc.branchOrProvider || "",
    openingBalance: doc.openingBalance,
    openingDate: doc.openingDate,
    isDefault: Boolean(doc.isDefault),
    isActive: doc.isActive !== false,
  };
}

export function toTicketDTO(doc: ITicketDoc): Ticket {
  return {
    id: doc._id.toString(),
    dateOfBooking: doc.dateOfBooking,
    ticketNumber: doc.ticketNumber,
    customerName: doc.customerName,
    fromLocation: doc.fromLocation,
    toLocation: doc.toLocation,
    rate: doc.rate,
    paidAmount: doc.paidAmount,
    refundAmount: doc.refundAmount || 0,
    refundDate: doc.refundDate || "",
    whoBooked: doc.whoBooked,
    paymentStatus: doc.paymentStatus,
    paymentMethod: doc.paymentMethod,
    bankAccountId: doc.bankAccountId ? doc.bankAccountId.toString() : undefined,
    bankAccountName: doc.bankAccountName || undefined,
    dateOfPayment: doc.dateOfPayment || "",
    payingName: doc.payingName || doc.customerName,
    contactNumber: doc.contactNumber || "",
    whoReceivedPayment: doc.whoReceivedPayment || "",
    remarks: doc.remarks || "",
    createdAt: doc.createdAt
      ? new Date(doc.createdAt).toISOString()
      : new Date().toISOString(),
    updatedAt: doc.updatedAt
      ? new Date(doc.updatedAt).toISOString()
      : new Date().toISOString(),
    createdBy: doc.createdBy,
  };
}

export function toTransactionDTO(doc: ITransactionDoc): Transaction {
  return {
    id: doc._id.toString(),
    voucherNo: doc.voucherNo,
    date: doc.date,
    ledger: doc.ledger,
    type: doc.type,
    category: doc.category,
    amount: doc.amount,
    remarks: doc.remarks,
    personName: doc.personName,
    recordedBy: doc.recordedBy,
    referenceNo: doc.referenceNo || undefined,
    ticketId: doc.ticketId ? doc.ticketId.toString() : undefined,
    bankAccountId: doc.bankAccountId ? doc.bankAccountId.toString() : undefined,
    bankAccountName: doc.bankAccountName || undefined,
    paymentMethod: doc.paymentMethod,
    isAutoGenerated: Boolean(doc.isAutoGenerated),
    createdAt: doc.createdAt
      ? new Date(doc.createdAt).toISOString()
      : new Date().toISOString(),
    updatedAt: doc.updatedAt
      ? new Date(doc.updatedAt).toISOString()
      : doc.createdAt
      ? new Date(doc.createdAt).toISOString()
      : new Date().toISOString(),
  };
}

export function toSystemBalanceDTO(doc: ISystemBalanceDoc): SystemBalanceEntry {
  return {
    id: doc._id.toString(),
    date: doc.date,
    amount: doc.amount,
    remarks: doc.remarks || "",
    enteredBy: doc.enteredBy,
    enteredAt: new Date(doc.enteredAt).toISOString(),
    editHistory: (doc.editHistory || []).map((h) => ({
      editedAt: new Date(h.editedAt).toISOString(),
      editedBy: h.editedBy,
      previousAmount: h.previousAmount,
      newAmount: h.newAmount,
      note: h.note,
    })),
  };
}

export function toDailyCashDTO(doc: IDailyCashClosingDoc): DailyCashClosing {
  return {
    id: doc._id.toString(),
    date: doc.date,
    openingCash: doc.openingCash,
    actualClosingCash:
      doc.actualClosingCash === undefined ? null : doc.actualClosingCash,
    remarks: doc.remarks || "",
    closedBy: doc.closedBy || undefined,
    closedAt: doc.closedAt ? new Date(doc.closedAt).toISOString() : undefined,
    isLocked: Boolean(doc.isLocked),
  };
}

export function toAuditLogDTO(doc: IAuditLogDoc): AuditLogEntry {
  return {
    id: doc._id.toString(),
    timestamp: new Date(doc.timestamp).toISOString(),
    user: doc.user,
    role: doc.role,
    action: doc.action,
    module: doc.module,
    summary: doc.summary,
  };
}

export function toSettingsDTO(doc: IAppSettingsDoc | null): AppSettings {
  return {
    companyName:
      doc?.companyName || "Best Mid-West Tours & Travels Pvt. Ltd",
    companyTagline:
      doc?.companyTagline ||
      "Ticket Sales, Payment & Daily Cash Ledger System",
    address: doc?.address || "",
    phone: doc?.phone || "",
    panNumber: doc?.panNumber || "",
  };
}

export async function generateNextVoucherNo(): Promise<string> {
  // Ensure counter starts at least at the highest existing VCH-XXXX number so deletions never cause duplicate vouchers
  const existing = await CounterModel.findById("voucherNo").lean();
  if (!existing) {
    const txns = await TransactionModel.find({}, { voucherNo: 1 }).lean();
    let maxSeq = 0;
    for (const tx of txns) {
      const m = /^VCH-(\d+)$/i.exec(tx.voucherNo || "");
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    }
    await CounterModel.findByIdAndUpdate(
      "voucherNo",
      { $setOnInsert: { seq: maxSeq } },
      { upsert: true }
    );
  }

  const counter = await CounterModel.findByIdAndUpdate(
    "voucherNo",
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" }
  ).lean();

  const nextSeq = counter?.seq ?? 1;
  return `VCH-${String(nextSeq).padStart(4, "0")}`;
}
