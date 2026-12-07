import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { checkCashDayLocked } from "@/lib/cashLock";
import { connectDB } from "@/lib/db";
import { bulkTicketsInputSchema } from "@/lib/validators";
import {
  AuditLogModel,
  BankAccountModel,
  generateNextVoucherNo,
  LocationModel,
  TicketModel,
  toTicketDTO,
  TransactionModel,
} from "@/models";
import { formatNPR } from "@/lib/format";

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const body = await request.json().catch(() => null);
    const parsed = bulkTicketsInputSchema.safeParse(body);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      const rowIdx =
        first?.path?.[0] === "tickets" && typeof first.path[1] === "number"
          ? `Row ${first.path[1] + 1}: `
          : "";
      return NextResponse.json(
        { error: `${rowIdx}${first?.message || "Invalid bulk ticket data."}` },
        { status: 400 }
      );
    }

    const { tickets: rows, saveNewLocations } = parsed.data;

    // 1. Validate duplicate ticket numbers within batch & against existing DB BEFORE writing anything
    const seenInBatch = new Map<string, number>();
    const ticketNumbers: string[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const prevRow = seenInBatch.get(row.ticketNumber);
      if (prevRow !== undefined) {
        return NextResponse.json(
          {
            error: `Duplicate Ticket Number "${row.ticketNumber}" in Row ${prevRow + 1} and Row ${i + 1}.`,
          },
          { status: 409 }
        );
      }
      seenInBatch.set(row.ticketNumber, i);
      ticketNumbers.push(row.ticketNumber);

      if (row.whoBooked.trim().toLowerCase() === "admin") {
        return NextResponse.json(
          { error: `Row ${i + 1}: Please select an actual staff member for Who Booked.` },
          { status: 400 }
        );
      }

      const isRefund = row.paymentStatus === "Refund";
      const isPending = row.paymentStatus === "Pending";
      if (!isPending && row.paymentMethod === "None") {
        return NextResponse.json(
          { error: `Row ${i + 1}: Select a Payment / Refund Method.` },
          { status: 400 }
        );
      }
      if (
        !isPending &&
        (!row.whoReceivedPayment.trim() ||
          row.whoReceivedPayment.trim().toLowerCase() === "admin")
      ) {
        return NextResponse.json(
          {
            error: `Row ${i + 1}: Please select a staff member for ${
              isRefund ? "Refund Handled By" : "Who Received Payment"
            }.`,
          },
          { status: 400 }
        );
      }
      if (
        row.paymentStatus === "Partially Paid" &&
        (row.paidAmount <= 0 || row.paidAmount >= row.rate)
      ) {
        return NextResponse.json(
          {
            error: `Row ${i + 1}: For Partially Paid tickets, Paid Amount must be > 0 and < Rate.`,
          },
          { status: 400 }
        );
      }
      if (
        isRefund &&
        ((row.refundAmount ?? 0) <= 0 || (row.refundAmount ?? 0) > row.rate)
      ) {
        return NextResponse.json(
          {
            error: `Row ${i + 1}: For Refund tickets, Refund Amount must be > 0 and <= Rate.`,
          },
          { status: 400 }
        );
      }
    }

    const existingDupes = await TicketModel.find(
      { ticketNumber: mongoose.trusted({ $in: ticketNumbers }) },
      { ticketNumber: 1 }
    ).lean();
    if (existingDupes.length > 0) {
      const dupeList = existingDupes
        .slice(0, 5)
        .map((d) => `#${d.ticketNumber}`)
        .join(", ");
      return NextResponse.json(
        {
          error: `Ticket Number(s) already exist in database: ${dupeList}. Please fix duplicates before importing.`,
        },
        { status: 409 }
      );
    }

    // 1b. Enforce closed-day cash lock for any cash rows in the batch before writing anything
    const cashDates = new Set<string>();
    for (const row of rows) {
      if (row.paymentStatus !== "Pending" && row.paymentMethod === "Cash") {
        cashDates.add(row.dateOfPayment || row.dateOfBooking);
      }
    }
    for (const dt of cashDates) {
      const lockErr = await checkCashDayLocked(dt);
      if (lockErr) {
        return NextResponse.json({ error: lockErr }, { status: 423 });
      }
    }

    // 2. Load active bank accounts once for fast lookup
    const activeBanks = await BankAccountModel.find({ isActive: true }).lean();
    const defaultBank =
      activeBanks.find((b) => b.isDefault) || activeBanks[0] || null;
    const bankById = new Map(activeBanks.map((b) => [b._id.toString(), b]));

    // 3. Optionally register any brand-new From / To locations in MongoDB Locations directory
    if (saveNewLocations) {
      const existingLocs = await LocationModel.find({ isActive: true }).lean();
      const existingLocKeys = new Set(
        existingLocs.map((l) => l.name.trim().toLowerCase())
      );
      const locsToCreate: Array<{ name: string; code: string; isActive: boolean }> = [];
      for (const row of rows) {
        for (const rawLoc of [row.fromLocation, row.toLocation]) {
          const clean = rawLoc.trim();
          const key = clean.toLowerCase();
          if (clean.length >= 2 && !existingLocKeys.has(key)) {
            existingLocKeys.add(key);
            locsToCreate.push({ name: clean, code: "", isActive: true });
          }
        }
      }
      if (locsToCreate.length > 0) {
        await LocationModel.insertMany(locsToCreate);
      }
    }

    // 4. Create all tickets and linked ledger vouchers sequentially to guarantee unique VCH-XXXX numbers
    const createdTickets = [];
    let totalActiveSales = 0;
    let totalCollected = 0;
    let totalRefunded = 0;

    for (const input of rows) {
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

      let bankAccountId: mongoose.Types.ObjectId | null = null;
      let bankAccountName = "";

      if (normalizedStatus !== "Pending" && normalizedMethod !== "Cash") {
        const bankDoc =
          (input.bankAccountId && bankById.get(input.bankAccountId)) || defaultBank;
        if (bankDoc) {
          bankAccountId = bankDoc._id;
          bankAccountName = bankDoc.name;
        }
      }

      const effectiveDate = input.dateOfPayment || input.dateOfBooking;

      const createdTicket = await TicketModel.create({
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
          normalizedStatus === "Pending" ? "" : input.whoReceivedPayment,
        remarks: input.remarks || "",
        createdBy: auth.user.name,
      });

      if (isRefund) {
        totalRefunded += refundAmount;
      } else {
        totalActiveSales += input.rate;
        totalCollected += paidAmount;
      }

      if (isRefund && refundAmount > 0 && normalizedMethod !== "None") {
        const isCash = normalizedMethod === "Cash";
        const voucherNo = await generateNextVoucherNo();
        await TransactionModel.create({
          voucherNo,
          date: effectiveDate,
          ledger: isCash ? "Cash" : "Bank",
          type: isCash ? "Cash Out" : "Bank Withdrawal",
          category: "Customer Refund",
          amount: refundAmount,
          remarks: `Ticket refund #${createdTicket.ticketNumber} (${createdTicket.customerName} • ${createdTicket.fromLocation}–${createdTicket.toLocation})`,
          personName: createdTicket.payingName || createdTicket.customerName,
          recordedBy: createdTicket.whoReceivedPayment || createdTicket.whoBooked,
          referenceNo: createdTicket.ticketNumber,
          ticketId: createdTicket._id,
          bankAccountId: isCash ? null : bankAccountId,
          bankAccountName: isCash ? "" : bankAccountName,
          paymentMethod: normalizedMethod,
          isAutoGenerated: true,
        });
      } else if (paidAmount > 0 && normalizedMethod !== "None") {
        const isCash = normalizedMethod === "Cash";
        const voucherNo = await generateNextVoucherNo();
        await TransactionModel.create({
          voucherNo,
          date: effectiveDate,
          ledger: isCash ? "Cash" : "Bank",
          type: isCash ? "Cash In" : "Bank Deposit",
          category: "Ticket Payment",
          amount: paidAmount,
          remarks: `${
            normalizedStatus === "Partially Paid" ? "Partial ticket" : "Ticket"
          } payment #${createdTicket.ticketNumber} (${createdTicket.customerName} • ${
            createdTicket.fromLocation
          }–${createdTicket.toLocation})`,
          personName: createdTicket.payingName || createdTicket.customerName,
          recordedBy: createdTicket.whoReceivedPayment || createdTicket.whoBooked,
          referenceNo: createdTicket.ticketNumber,
          ticketId: createdTicket._id,
          bankAccountId: isCash ? null : bankAccountId,
          bankAccountName: isCash ? "" : bankAccountName,
          paymentMethod: normalizedMethod,
          isAutoGenerated: true,
        });
      }

      createdTickets.push(toTicketDTO(createdTicket.toObject()));
    }

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "CREATE",
      module: "Tickets",
      summary: `Bulk imported ${createdTickets.length} ticket(s) from Excel/table — Sales ${formatNPR(
        totalActiveSales
      )}, Collected ${formatNPR(totalCollected)}${
        totalRefunded > 0 ? `, Refunded ${formatNPR(totalRefunded)}` : ""
      }`,
    });

    return NextResponse.json(
      {
        count: createdTickets.length,
        tickets: createdTickets,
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
    console.error("POST /api/tickets/bulk error:", err);
    return NextResponse.json(
      { error: "Failed to save bulk tickets." },
      { status: 500 }
    );
  }
}
