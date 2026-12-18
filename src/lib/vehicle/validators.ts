import { z } from "zod";

export const VMS_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || VMS_DATE_REGEX.test(v), "Date must be YYYY-MM-DD.")
  .optional()
  .default("");

export const vehicleInputSchema = z.object({
  plateNumber: z
    .string()
    .trim()
    .min(2, "Plate number is required.")
    .max(40),
  modelType: z
    .string()
    .trim()
    .min(2, "Vehicle model / type is required.")
    .max(80),
  seatingCapacity: z.number().int().min(1).max(120).optional().default(4),
  status: z
    .enum(["Active", "In Maintenance", "Inactive"])
    .optional()
    .default("Active"),
  currentOdometer: z.number().finite().min(0).optional().default(0),
  insuranceExpiry: optionalDate,
  taxBluebookExpiry: optionalDate,
  routePermitExpiry: optionalDate,
  fitnessExpiry: optionalDate,
  notes: z.string().trim().max(500).optional().default(""),
});

export const driverInputSchema = z.object({
  fullName: z.string().trim().min(2, "Driver full name is required.").max(100),
  phone: z.string().trim().max(30).optional().default(""),
  licenseNumber: z.string().trim().max(60).optional().default(""),
  licenseExpiry: optionalDate,
  defaultVehicleId: z.string().trim().optional().nullable().default(""),
  salaryRate: z.number().finite().min(0).optional().default(0),
  allowanceRate: z.number().finite().min(0).optional().default(0),
  status: z.enum(["Active", "Inactive"]).optional().default("Active"),
  notes: z.string().trim().max(500).optional().default(""),
});

export const tripPaymentInputSchema = z.object({
  amount: z.number().finite().positive("Payment amount must be greater than Rs. 0."),
  paidDate: z.string().regex(VMS_DATE_REGEX, "Paid Date must be YYYY-MM-DD."),
  paymentMethod: z.literal("Bank").optional().default("Bank"),
  accountId: z.string().trim().optional().nullable().default(""),
  referenceNo: z.string().trim().max(80).optional().default(""),
  remarks: z.string().trim().max(300).optional().default(""),
});

export const tripInputSchema = z
  .object({
    fromDate: z.string().regex(VMS_DATE_REGEX, "From Date must be YYYY-MM-DD."),
    toDate: z.string().regex(VMS_DATE_REGEX, "To Date must be YYYY-MM-DD."),
    vehicleId: z.string().trim().min(1, "Please select a Vehicle."),
    driverId: z.string().trim().optional().nullable().default(""),
    route: z.string().trim().max(160).optional().default(""),
    fare: z.number().finite().positive("Trip Fare must be greater than Rs. 0."),
    payeeName: z.string().trim().min(1, "Payee Name is required.").max(120),
    contactNumber: z.string().trim().max(30).optional().default(""),
    remarks: z.string().trim().max(500).optional().default(""),
    tripExpense: z.number().finite().min(0, "Trip expense cannot be negative.").optional(),
    tripExpenseNote: z.string().trim().max(300).optional().default(""),
    initialPayment: z
      .object({
        amount: z.number().finite().min(0),
        paidDate: optionalDate,
        paymentMethod: z.literal("Bank").optional().default("Bank"),
        accountId: z.string().trim().optional().nullable().default(""),
        referenceNo: z.string().trim().max(80).optional().default(""),
        remarks: z.string().trim().max(300).optional().default(""),
      })
      .optional(),
  })
  .refine((data) => data.toDate >= data.fromDate, {
    message: "To Date cannot be earlier than From Date.",
    path: ["toDate"],
  });

export const SAFE_IMAGE_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

export const vehicleExpenseInputSchema = z.object({
  date: z.string().regex(VMS_DATE_REGEX, "Expense Date must be YYYY-MM-DD."),
  category: z.enum(["Oil/Fuel", "Maintenance", "Salary", "Advance", "Other"]),
  vehicleId: z.string().trim().optional().nullable().default(""),
  driverId: z.string().trim().optional().nullable().default(""),
  amount: z.number().finite().positive("Expense amount must be greater than Rs. 0."),
  paymentMethod: z.literal("Bank").optional().default("Bank"),
  accountId: z.string().trim().optional().nullable().default(""),
  odometer: z.number().finite().min(0).nullable().optional().default(null),
  fuelLiters: z.number().finite().positive().nullable().optional().default(null),
  billPhoto: z
    .string()
    .max(2_500_000, "Bill photo is too large (max ~1.8 MB).")
    .refine(
      (v) => v === "" || SAFE_IMAGE_DATA_URL_REGEX.test(v),
      "Invalid bill photo format."
    )
    .optional()
    .default(""),
  remarks: z.string().trim().max(500).optional().default(""),
});

export const vehicleAccountInputSchema = z.object({
  name: z.string().trim().min(2, "Bank account name is required.").max(100),
  methodType: z.literal("Bank").optional().default("Bank"),
  accountNumber: z.string().trim().max(60).optional().default(""),
  openingBalance: z.number().finite().min(0).optional().default(0),
  isDefault: z.boolean().optional().default(false),
});

export const vehicleSettingsInputSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required.").max(140),
  companyTagline: z.string().trim().max(180).optional().default(""),
  address: z.string().trim().max(200).optional().default(""),
  phone: z.string().trim().max(60).optional().default(""),
  panNumber: z.string().trim().max(40).optional().default(""),
  expiryWarningDays: z.number().int().min(7).max(90).optional().default(30),
  expiryUrgentDays: z.number().int().min(1).max(45).optional().default(15),
  overdueTripDays: z.number().int().min(1).max(60).optional().default(7),
});
