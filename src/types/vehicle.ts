export type VehicleStatus = "Active" | "In Maintenance" | "Inactive";

export type DriverStatus = "Active" | "Inactive";

export type TripPaymentStatus = "Unpaid" | "Partial" | "Paid";

export type VehiclePaymentMethod = "Bank";

export type VehicleExpenseCategory =
  | "Oil/Fuel"
  | "Maintenance"
  | "Salary"
  | "Advance"
  | "Other";

export interface VehiclePaymentAccount {
  id: string;
  name: string;
  methodType: VehiclePaymentMethod;
  accountNumber: string;
  openingBalance: number;
  isDefault: boolean;
  isActive: boolean;
}

export interface VehicleItem {
  id: string;
  plateNumber: string;
  modelType: string;
  seatingCapacity: number;
  status: VehicleStatus;
  currentOdometer: number;
  insuranceExpiry: string; // YYYY-MM-DD or ""
  taxBluebookExpiry: string; // YYYY-MM-DD or ""
  routePermitExpiry: string; // YYYY-MM-DD or ""
  fitnessExpiry: string; // YYYY-MM-DD or ""
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface DriverItem {
  id: string;
  fullName: string;
  phone: string;
  licenseNumber: string;
  licenseExpiry: string; // YYYY-MM-DD or ""
  defaultVehicleId: string;
  defaultVehiclePlate: string;
  salaryRate: number; // monthly salary
  allowanceRate: number; // per-day / per-trip allowance
  status: DriverStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TripPaymentRecord {
  id: string;
  amount: number;
  paidDate: string; // YYYY-MM-DD
  paymentMethod: VehiclePaymentMethod;
  accountId: string;
  accountName: string;
  referenceNo: string;
  remarks: string;
  createdAt: string;
}

export interface TripItem {
  id: string;
  tripCode: string; // TRP-0001
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  days: number;
  vehicleId: string;
  vehiclePlate: string;
  vehicleModel: string;
  driverId: string;
  driverName: string;
  route: string;
  fare: number;
  payeeName: string;
  contactNumber: string;
  remarks: string;
  payments: TripPaymentRecord[];
  paidAmount: number;
  balanceDue: number;
  paymentStatus: TripPaymentStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface VehicleExpenseItem {
  id: string;
  voucherNo: string; // EXP-0001
  date: string; // YYYY-MM-DD
  category: VehicleExpenseCategory;
  vehicleId: string; // "" for general office overhead
  vehiclePlate: string;
  driverId: string; // optional, used for Salary / Advance
  driverName: string;
  amount: number;
  paymentMethod: VehiclePaymentMethod;
  accountId: string;
  accountName: string;
  odometer: number | null;
  previousOdometer: number | null;
  fuelLiters: number | null;
  computedMileage: number | null; // km per liter
  mileageAlert: boolean;
  billPhoto: string; // optional base64 data URL
  remarks: string;
  tripId?: string;
  tripCode?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface VehicleSettings {
  companyName: string;
  companyTagline: string;
  address: string;
  phone: string;
  panNumber: string;
  expiryWarningDays: number; // default 30
  expiryUrgentDays: number; // default 15
  overdueTripDays: number; // default 7
}

export interface VehicleAuditLog {
  id: string;
  timestamp: string;
  user: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "PAYMENT" | "BACKUP" | "SETTINGS";
  module: string;
  summary: string;
}

export interface VehicleStoreState {
  vehicles: VehicleItem[];
  drivers: DriverItem[];
  trips: TripItem[];
  expenses: VehicleExpenseItem[];
  accounts: VehiclePaymentAccount[];
  settings: VehicleSettings;
  auditLogs: VehicleAuditLog[];
}

export interface ExpiryAlertItem {
  id: string;
  entityType: "Vehicle" | "Driver";
  entityId: string;
  entityLabel: string;
  documentType: string;
  expiryDate: string;
  daysRemaining: number;
  severity: "expired" | "urgent" | "warning";
}

export interface VehiclePnLRow {
  vehicleId: string;
  plateNumber: string;
  modelType: string;
  status: VehicleStatus;
  tripCount: number;
  totalDays: number;
  revenue: number;
  collected: number;
  pending: number;
  oilFuel: number;
  maintenance: number;
  salary: number;
  advance: number;
  other: number;
  totalExpenses: number;
  netProfit: number;
  avgMileage: number | null;
}
