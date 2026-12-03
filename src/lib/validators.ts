import { z } from "zod";

export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TICKET_NUMBER_REGEX = /^\d{6,15}$/;

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required."),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters.")
    .max(100),
});

export const staffCreateSchema = z.object({
  name: z.string().trim().min(2, "Staff name must be at least 2 characters.").max(100),
  designation: z.string().trim().max(80).optional().default("Booking Staff"),
  phone: z.string().trim().max(30).optional().default(""),
});

export const locationCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Location / city name must be at least 2 characters.")
    .max(80),
  code: z.string().trim().max(10).optional().default(""),
});

export const ticketInputSchema = z.object({
  dateOfBooking: z
    .string()
    .regex(DATE_REGEX, "Date of Booking must be YYYY-MM-DD."),
  ticketNumber: z
    .string()
    .trim()
    .regex(
      TICKET_NUMBER_REGEX,
      "Ticket Number must be 6 to 15 digits (numbers only, text format)."
    ),
  customerName: z.string().trim().min(1, "Customer Name is required.").max(120),
  fromLocation: z.string().trim().min(1, "From location is required.").max(80),
  toLocation: z.string().trim().min(1, "To location is required.").max(80),
  rate: z.number().finite().positive("Ticket Rate must be greater than Rs. 0."),
  paidAmount: z.number().finite().min(0),
  refundAmount: z.number().finite().min(0).optional().default(0),
  whoBooked: z.string().trim().min(1, "Please select Who Booked.").max(100),
  paymentStatus: z.enum(["Paid", "Pending", "Partially Paid", "Refund"]),
  paymentMethod: z.enum(["Cash", "Bank Transfer", "QR Payment", "eSewa", "None"]),
  bankAccountId: z.string().trim().optional().nullable(),
  dateOfPayment: z.string().trim().optional().default(""),
  payingName: z.string().trim().max(120).optional().default(""),
  contactNumber: z.string().trim().max(30).optional().default(""),
  whoReceivedPayment: z.string().trim().max(100).optional().default(""),
  remarks: z.string().trim().max(400).optional().default(""),
});

export const bulkTicketsInputSchema = z.object({
  tickets: z
    .array(ticketInputSchema)
    .min(1, "Add at least one ticket row to save.")
    .max(200, "Maximum 200 tickets can be imported per batch."),
  saveNewLocations: z.boolean().optional().default(true),
});

export const recordPaymentSchema = z.object({
  amount: z.number().finite().positive("Payment amount must be greater than 0."),
  paymentMethod: z.enum(["Cash", "Bank Transfer", "QR Payment", "eSewa"]),
  bankAccountId: z.string().trim().optional().nullable(),
  dateOfPayment: z
    .string()
    .regex(DATE_REGEX, "Date of Payment must be YYYY-MM-DD."),
  payingName: z.string().trim().min(1, "Paying Name is required.").max(120),
  whoReceivedPayment: z
    .string()
    .trim()
    .min(1, "Please select Who Received Payment.")
    .max(100),
  referenceNo: z.string().trim().max(80).optional().default(""),
  remarks: z.string().trim().max(400).optional().default(""),
});

export const refundTicketSchema = z.object({
  amount: z.number().finite().positive("Refund amount must be greater than Rs. 0."),
  refundMethod: z.enum(["Cash", "Bank Transfer", "QR Payment", "eSewa"]),
  bankAccountId: z.string().trim().optional().nullable(),
  refundDate: z.string().regex(DATE_REGEX, "Refund date must be YYYY-MM-DD."),
  handledBy: z.string().trim().min(1, "Please select staff handling refund.").max(100),
  referenceNo: z.string().trim().max(80).optional().default(""),
  remarks: z.string().trim().max(400).optional().default(""),
});

export const transactionInputSchema = z.object({
  date: z.string().regex(DATE_REGEX, "Transaction date must be YYYY-MM-DD."),
  type: z.enum([
    "Cash In",
    "Cash Out",
    "Bank Deposit",
    "Bank Withdrawal",
    "Cash to Bank Transfer",
  ]),
  category: z.enum([
    "Ticket Payment",
    "Cash Deposit to Bank",
    "Office Expense",
    "Vehicle Expense",
    "Fuel Expense",
    "Employee Salary",
    "Customer Refund",
    "Other Income",
    "Other Expense",
  ]),
  amount: z.number().finite().positive("Amount must be greater than Rs. 0."),
  remarks: z.string().trim().min(1, "Remarks / Particulars are required.").max(400),
  personName: z.string().trim().min(1, "Received / Paid By is required.").max(120),
  referenceNo: z.string().trim().max(80).optional().default(""),
  bankAccountId: z.string().trim().optional().nullable(),
  paymentMethod: z
    .enum(["Cash", "Bank Transfer", "QR Payment", "eSewa", "None"])
    .optional(),
});

export const bankAccountCreateSchema = z.object({
  name: z.string().trim().min(2, "Account / Bank name is required.").max(120),
  accountType: z.enum(["Bank", "eSewa", "Khalti", "Wallet"]),
  accountNumber: z.string().trim().min(3, "Account / Mobile number is required.").max(60),
  branchOrProvider: z.string().trim().max(120).optional().default(""),
  openingBalance: z.number().finite().min(0, "Opening balance cannot be negative."),
  openingDate: z.string().regex(DATE_REGEX, "Opening date must be YYYY-MM-DD."),
  isDefault: z.boolean().optional().default(false),
});

export const bankAccountUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  accountType: z.enum(["Bank", "eSewa", "Khalti", "Wallet"]).optional(),
  accountNumber: z.string().trim().min(3).max(60).optional(),
  branchOrProvider: z.string().trim().max(120).optional(),
  openingBalance: z.number().finite().min(0).optional(),
  openingDate: z.string().regex(DATE_REGEX).optional(),
  isDefault: z.boolean().optional(),
});

export const systemBalanceCreateSchema = z.object({
  date: z.string().regex(DATE_REGEX, "Date must be YYYY-MM-DD."),
  amount: z.number().finite().min(0, "System balance cannot be negative."),
  remarks: z.string().trim().max(400).optional().default(""),
});

export const systemBalanceEditSchema = z.object({
  amount: z.number().finite().min(0, "System balance cannot be negative."),
  remarks: z.string().trim().max(400).optional().default(""),
  editNote: z.string().trim().min(1, "Reason for correction is required.").max(300),
});

export const dailyCashClosingSchema = z.object({
  date: z.string().regex(DATE_REGEX, "Date must be YYYY-MM-DD."),
  openingCash: z.number().finite().min(0, "Opening cash cannot be negative."),
  actualClosingCash: z.number().finite().min(0).nullable(),
  remarks: z.string().trim().max(400).optional().default(""),
});
