import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { checkCashDayLocked } from "@/lib/cashLock";
import { connectDB, withMongoTransaction } from "@/lib/db";
import { DATE_REGEX, ticketInputSchema } from "@/lib/validators";
import {
  AuditLogModel,
  BankAccountModel,
  generateNextVoucherNo,
  TicketModel,
  toTicketDTO,
  toTransactionDTO,
  TransactionModel,
} from "@/models";
import { formatNPR } from "@/lib/format";

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  await connectDB();
  const params = request.nextUrl.searchParams;
  const status = params.get("status");
  const date = params.get("date");
  const from = params.get("from");
  const to = params.get("to");
  const page = Number(params.get("page") || 0);
  const limit = Math.min(200, Math.max(0, Number(params.get("limit") || 0)));

  const filter: Record<string, unknown> = {};
  if (status && ["Paid", "Pending", "Partially Paid", "Refund"].includes(status)) {
    filter.paymentStatus = status;
  }
  if (date && DATE_REGEX.test(date)) filter.dateOfBooking = date;
  else if (from || to) {
    const range: Record<string, string> = {};
    if (from && DATE_REGEX.test(from)) range.$gte = from;
    if (to && DATE_REGEX.test(to)) range.$lte = to;
    if (Object.keys(range).length > 0) {
      filter.dateOfBooking = mongoose.trusted(range);
    }
  }

  let query = TicketModel.find(filter).sort({ dateOfBooking: -1, createdAt: -1 });
  if (page > 0 && limit > 0) {
    query = query.skip((page - 1) * limit).limit(limit);
  }
  const [tickets, total] = await Promise.all([
    query.lean(),
    page > 0 && limit > 0 ? TicketModel.countDocuments(filter) : Promise.resolve(-1),
  ]);

  return NextResponse.json({
    tickets: tickets.map(toTicketDTO),
    ...(total >= 0 ? { total, page, limit } : {}),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const body = await request.json().catch(() => null);
    const parsed = ticketInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid ticket data." },
        { status: 400 }
      );
    }

    const input = parsed.data;

    const duplicate = await TicketModel.findOne({
      ticketNumber: input.ticketNumber,
    }).lean();
    if (duplicate) {
      return NextResponse.json(
        {
          error: `Ticket Number "${input.ticketNumber}" already exists. Duplicate ticket numbers are not allowed.`,
        },
        { status: 409 }
      );
    }

    const isRefund = input.paymentStatus === "Refund";
    const paidAmount = isRefund
      ? 0
      : input.paymentStatus === "Paid"
      ? input.rate
      : input.paymentStatus === "Pending"
      ? 0
      : Math.min(input.rate, Math.max(0, input.paidAmount));

    const refundAmount = isRefund
      ? input.refundAmount && input.refundAmount > 0
        ? Math.min(input.rate, input.refundAmount)
        : input.rate
      : 0;

    const normalizedStatus = isRefund
      ? "Refund"
      : paidAmount >= input.rate && input.rate > 0
      ? "Paid"
      : paidAmount > 0
      ? "Partially Paid"
      : "Pending";

    const normalizedMethod =
      normalizedStatus === "Pending" ? "None" : input.paymentMethod;

    if (normalizedStatus !== "Pending" && normalizedMethod === "None") {
      return NextResponse.json(
        { error: "Select a Payment / Refund Method." },
        { status: 400 }
      );
    }

    let bankAccountId: mongoose.Types.ObjectId | null = null;
    let bankAccountName = "";

    if (normalizedStatus !== "Pending" && normalizedMethod !== "Cash") {
      let bankDoc =
        input.bankAccountId && mongoose.Types.ObjectId.isValid(input.bankAccountId)
          ? await BankAccountModel.findById(input.bankAccountId).lean()
          : null;
      if (!bankDoc) {
        bankDoc =
          (await BankAccountModel.findOne({ isDefault: true, isActive: true }).lean()) ||
          (await BankAccountModel.findOne({ isActive: true }).lean());
      }
      if (bankDoc) {
        bankAccountId = bankDoc._id;
        bankAccountName = bankDoc.name;
      }
    }

    const effectiveDate = input.dateOfPayment || input.dateOfBooking;

    if (
      normalizedMethod === "Cash" &&
      ((isRefund && refundAmount > 0) || (!isRefund && paidAmount > 0))
    ) {
      const lockErr = await checkCashDayLocked(effectiveDate);
      if (lockErr) return NextResponse.json({ error: lockErr }, { status: 423 });
    }

    const willCreateTxn =
      (isRefund && refundAmount > 0 && normalizedMethod !== "None") ||
      (!isRefund && paidAmount > 0 && normalizedMethod !== "None");
    const voucherNo = willCreateTxn ? await generateNextVoucherNo() : "";

    const { createdTicket, createdTxn } = await withMongoTransaction(async (session) => {
      const opts = session ? { session } : undefined;
      const [ticketDoc] = await TicketModel.create(
        [
          {
            dateOfBooking: input.dateOfBooking,
            ticketNumber: input.ticketNumber,
            customerName: input.customerName,
            fromLocation: input.fromLocation,
            toLocation: input.toLocation,
            rate: input.rate,
            paidAmount,
            refundAmount,
            refundDate: isRefund ? effectiveDate : "",
            whoBooked: input.whoBooked,
            paymentStatus: normalizedStatus,
            paymentMethod: normalizedMethod,
            bankAccountId,
            bankAccountName,
            dateOfPayment: normalizedStatus === "Pending" ? "" : effectiveDate,
            payingName: input.payingName || input.customerName,
            contactNumber: input.contactNumber || "",
            whoReceivedPayment:
              normalizedStatus === "Pending"
                ? ""
                : input.whoReceivedPayment || auth.user.name,
            remarks: input.remarks || "",
            createdBy: auth.user.name,
          },
        ],
        opts
      );

      let txnDoc = null;
      if (isRefund && refundAmount > 0 && normalizedMethod !== "None") {
        const isCash = normalizedMethod === "Cash";
        const [created] = await TransactionModel.create(
          [
            {
              voucherNo,
              date: effectiveDate,
              ledger: isCash ? "Cash" : "Bank",
              type: isCash ? "Cash Out" : "Bank Withdrawal",
              category: "Customer Refund",
              amount: refundAmount,
              remarks: `Ticket refund #${ticketDoc.ticketNumber} (${ticketDoc.customerName} • ${ticketDoc.fromLocation}–${ticketDoc.toLocation})`,
              personName: ticketDoc.payingName || ticketDoc.customerName,
              recordedBy: ticketDoc.whoReceivedPayment || auth.user.name,
              referenceNo: ticketDoc.ticketNumber,
              ticketId: ticketDoc._id,
              bankAccountId: isCash ? null : bankAccountId,
              bankAccountName: isCash ? "" : bankAccountName,
              paymentMethod: normalizedMethod,
              isAutoGenerated: true,
            },
          ],
          opts
        );
        txnDoc = created;
      } else if (paidAmount > 0 && normalizedMethod !== "None") {
        const isCash = normalizedMethod === "Cash";
        const [created] = await TransactionModel.create(
          [
            {
              voucherNo,
              date: effectiveDate,
              ledger: isCash ? "Cash" : "Bank",
              type: isCash ? "Cash In" : "Bank Deposit",
              category: "Ticket Payment",
              amount: paidAmount,
              remarks: `${
                normalizedStatus === "Partially Paid" ? "Partial ticket" : "Ticket"
              } payment #${ticketDoc.ticketNumber} (${ticketDoc.customerName} • ${
                ticketDoc.fromLocation
              }–${ticketDoc.toLocation})`,
              personName: ticketDoc.payingName || ticketDoc.customerName,
              recordedBy: ticketDoc.whoReceivedPayment || auth.user.name,
              referenceNo: ticketDoc.ticketNumber,
              ticketId: ticketDoc._id,
              bankAccountId: isCash ? null : bankAccountId,
              bankAccountName: isCash ? "" : bankAccountName,
              paymentMethod: normalizedMethod,
              isAutoGenerated: true,
            },
          ],
          opts
        );
        txnDoc = created;
      }

      await AuditLogModel.create(
        [
          {
            user: auth.user.name,
            role: auth.user.role,
            action: isRefund ? "REFUND" : "CREATE",
            module: "Tickets",
            summary: `${isRefund ? "Refunded" : "Booked"} #${ticketDoc.ticketNumber} for ${ticketDoc.customerName} (${ticketDoc.fromLocation}–${ticketDoc.toLocation}, ${formatNPR(
              isRefund ? refundAmount : ticketDoc.rate
            )}, ${normalizedStatus}${bankAccountName ? ` · ${bankAccountName}` : ""})`,
          },
        ],
        opts
      );

      return { createdTicket: ticketDoc, createdTxn: txnDoc };
    });

    return NextResponse.json(
      {
        ticket: toTicketDTO(createdTicket.toObject()),
        transaction: createdTxn ? toTransactionDTO(createdTxn.toObject()) : null,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: number }).code === 11000
    ) {
      return NextResponse.json(
        { error: "Duplicate Ticket Number detected. Ticket numbers must be unique." },
        { status: 409 }
      );
    }
    console.error("POST /api/tickets error:", err);
    return NextResponse.json(
      { error: "Failed to save ticket." },
      { status: 500 }
    );
  }
}
