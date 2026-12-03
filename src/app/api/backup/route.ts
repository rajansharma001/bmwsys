import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import {
  AppSettingsModel,
  AuditLogModel,
  BankAccountModel,
  CounterModel,
  DailyCashClosingModel,
  LocationModel,
  StaffModel,
  SystemBalanceModel,
  TicketModel,
  toAuditLogDTO,
  toBankAccountDTO,
  toDailyCashDTO,
  toLocationDTO,
  toSettingsDTO,
  toStaffDTO,
  toSystemBalanceDTO,
  toTicketDTO,
  toTransactionDTO,
  TransactionModel,
} from "@/models";
import { DATE_REGEX, TICKET_NUMBER_REGEX } from "@/lib/validators";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const [
      tickets,
      transactions,
      bankAccounts,
      staff,
      locations,
      systemBalances,
      dailyClosings,
      auditLogs,
      settingsDoc,
    ] = await Promise.all([
      TicketModel.find({}).lean(),
      TransactionModel.find({}).lean(),
      BankAccountModel.find({}).lean(),
      StaffModel.find({ isActive: true }).lean(),
      LocationModel.find({ isActive: true }).lean(),
      SystemBalanceModel.find({}).lean(),
      DailyCashClosingModel.find({}).lean(),
      AuditLogModel.find({}).sort({ timestamp: -1 }).limit(500).lean(),
      AppSettingsModel.findOne({ key: "default" }).lean(),
    ]);

    return NextResponse.json({
      exportedAt: new Date().toISOString(),
      version: "mongodb-v3",
      data: {
        tickets: tickets.map(toTicketDTO),
        transactions: transactions.map(toTransactionDTO),
        bankAccounts: bankAccounts.map(toBankAccountDTO),
        staff: staff.map(toStaffDTO),
        locations: locations.map(toLocationDTO),
        systemBalances: systemBalances.map(toSystemBalanceDTO),
        dailyClosings: dailyClosings.map(toDailyCashDTO),
        auditLogs: auditLogs.map(toAuditLogDTO),
        settings: toSettingsDTO(settingsDoc),
      },
    });
  } catch (err) {
    console.error("GET /api/backup error:", err);
    return NextResponse.json({ error: "Backup export failed." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const body = await request.json().catch(() => null);

    const data = body?.data ?? body;
    if (
      !data ||
      !Array.isArray(data.tickets) ||
      !Array.isArray(data.bankAccounts) ||
      data.bankAccounts.length === 0
    ) {
      return NextResponse.json(
        { error: "Invalid backup JSON format (must include tickets and at least one bank account)." },
        { status: 400 }
      );
    }

    // Validate all tickets & bank accounts BEFORE touching existing MongoDB collections
    const seenTicketNumbers = new Set<string>();
    for (const b of data.bankAccounts) {
      if (!b || typeof b.name !== "string" || b.name.trim().length < 2) {
        return NextResponse.json(
          { error: "Backup validation failed: every bank account must have a valid name." },
          { status: 400 }
        );
      }
    }
    for (const t of data.tickets) {
      const tNo = String(t?.ticketNumber ?? "").trim();
      if (
        !TICKET_NUMBER_REGEX.test(tNo) ||
        !t?.customerName ||
        !t?.fromLocation ||
        !t?.toLocation ||
        !DATE_REGEX.test(String(t?.dateOfBooking ?? ""))
      ) {
        return NextResponse.json(
          { error: `Backup validation failed on ticket "${tNo || "unknown"}". Restore cancelled safely.` },
          { status: 400 }
        );
      }
      if (seenTicketNumbers.has(tNo)) {
        return NextResponse.json(
          { error: `Backup contains duplicate ticket number "${tNo}". Restore cancelled safely.` },
          { status: 400 }
        );
      }
      seenTicketNumbers.add(tNo);
    }

    const todayIso = new Date().toISOString().slice(0, 10);

    await Promise.all([
      TicketModel.deleteMany({}),
      TransactionModel.deleteMany({}),
      BankAccountModel.deleteMany({}),
      StaffModel.deleteMany({}),
      LocationModel.deleteMany({}),
      SystemBalanceModel.deleteMany({}),
      DailyCashClosingModel.deleteMany({}),
      CounterModel.deleteMany({}),
    ]);

    if (Array.isArray(data.staff)) {
      for (const st of data.staff) {
        if (!st?.name) continue;
        await StaffModel.create({
          name: String(st.name).trim(),
          designation: st.designation || "Booking Staff",
          phone: st.phone || "",
          isActive: true,
        });
      }
    }

    if (Array.isArray(data.locations)) {
      for (const loc of data.locations) {
        if (!loc?.name) continue;
        await LocationModel.create({
          name: String(loc.name).trim(),
          code: String(loc.code || "").trim().toUpperCase(),
          isActive: true,
        });
      }
    }

    const bankIdMap = new Map<string, string>();
    for (const b of data.bankAccounts) {
      const created = await BankAccountModel.create({
        name: b.name,
        accountType: b.accountType || "Bank",
        accountNumber: b.accountNumber || "000000",
        branchOrProvider: b.branchOrProvider || "",
        openingBalance: Number(b.openingBalance) || 0,
        openingDate: b.openingDate || todayIso,
        isDefault: Boolean(b.isDefault),
        isActive: true,
      });
      if (b.id) bankIdMap.set(b.id, created._id.toString());
    }

    const ticketIdMap = new Map<string, string>();
    for (const t of data.tickets) {
      const created = await TicketModel.create({
        dateOfBooking: t.dateOfBooking,
        ticketNumber: String(t.ticketNumber),
        customerName: t.customerName,
        fromLocation: t.fromLocation,
        toLocation: t.toLocation,
        rate: Number(t.rate) || 0,
        paidAmount: Number(t.paidAmount) || 0,
        refundAmount: Number(t.refundAmount) || 0,
        refundDate: t.refundDate || "",
        whoBooked: t.whoBooked || auth.user.name,
        paymentStatus: t.paymentStatus || "Pending",
        paymentMethod: t.paymentMethod || "None",
        bankAccountId: t.bankAccountId ? bankIdMap.get(t.bankAccountId) ?? null : null,
        bankAccountName: t.bankAccountName || "",
        dateOfPayment: t.dateOfPayment || "",
        payingName: t.payingName || t.customerName,
        contactNumber: t.contactNumber || "",
        whoReceivedPayment: t.whoReceivedPayment || "",
        remarks: t.remarks || "",
        createdBy: t.createdBy || auth.user.name,
      });
      if (t.id) ticketIdMap.set(t.id, created._id.toString());
    }

    if (Array.isArray(data.transactions)) {
      for (const tx of data.transactions) {
        await TransactionModel.create({
          voucherNo: tx.voucherNo || "VCH-0001",
          date: tx.date,
          ledger: tx.ledger,
          type: tx.type,
          category: tx.category,
          amount: Number(tx.amount) || 1,
          remarks: tx.remarks || "Restored entry",
          personName: tx.personName || auth.user.name,
          recordedBy: tx.recordedBy || auth.user.name,
          referenceNo: tx.referenceNo || "",
          ticketId: tx.ticketId ? ticketIdMap.get(tx.ticketId) ?? null : null,
          bankAccountId: tx.bankAccountId ? bankIdMap.get(tx.bankAccountId) ?? null : null,
          bankAccountName: tx.bankAccountName || "",
          paymentMethod: tx.paymentMethod || "Cash",
          isAutoGenerated: Boolean(tx.isAutoGenerated),
        });
      }
    }

    if (Array.isArray(data.systemBalances)) {
      for (const s of data.systemBalances) {
        await SystemBalanceModel.create({
          date: s.date,
          amount: Number(s.amount) || 0,
          remarks: s.remarks || "",
          enteredBy: s.enteredBy || auth.user.name,
          enteredAt: s.enteredAt ? new Date(s.enteredAt) : new Date(),
          editHistory: Array.isArray(s.editHistory) ? s.editHistory : [],
        });
      }
    }

    if (Array.isArray(data.dailyClosings)) {
      for (const c of data.dailyClosings) {
        await DailyCashClosingModel.create({
          date: c.date,
          openingCash: Number(c.openingCash) || 0,
          actualClosingCash: c.actualClosingCash ?? null,
          remarks: c.remarks || "",
          closedBy: c.closedBy || "",
          closedAt: c.closedAt ? new Date(c.closedAt) : null,
        });
      }
    }

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "SETTINGS",
      module: "Backup",
      summary: `Restored MongoDB backup (${data.tickets.length} tickets, ${data.bankAccounts.length} bank/wallet accounts)`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/backup error:", err);
    return NextResponse.json(
      { error: "Failed to restore backup into MongoDB." },
      { status: 500 }
    );
  }
}
