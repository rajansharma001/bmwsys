import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import ExcelJS from "exceljs";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { DATE_REGEX } from "@/lib/validators";
import {
  AppSettingsModel,
  BankAccountModel,
  TicketModel,
  toSettingsDTO,
  TransactionModel,
} from "@/models";
import { formatDDMMYYYY } from "@/lib/format";

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF0F2547" },
};

const TOTAL_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFEEF5FF" },
};

const NPR_NUM_FMT = '"Rs. "#,##0.00';

function styleHeaderRow(row: ExcelJS.Row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });
}

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const params = request.nextUrl.searchParams;
    const from = params.get("from") || "";
    const to = params.get("to") || "";

    const ticketFilter: Record<string, unknown> = {};
    const txnFilter: Record<string, unknown> = {};
    const validFrom = DATE_REGEX.test(from) ? from : "";
    const validTo = DATE_REGEX.test(to) ? to : "";
    if (validFrom || validTo) {
      const range: Record<string, string> = {};
      if (validFrom) range.$gte = validFrom;
      if (validTo) range.$lte = validTo;
      ticketFilter.dateOfBooking = mongoose.trusted(range);
      txnFilter.date = mongoose.trusted(range);
    }

    const [tickets, transactions, bankAccounts, settingsDoc] = await Promise.all([
      TicketModel.find(ticketFilter).sort({ dateOfBooking: -1, createdAt: -1 }).lean(),
      TransactionModel.find(txnFilter).sort({ date: 1, createdAt: 1 }).lean(),
      BankAccountModel.find({ isActive: true }).sort({ isDefault: -1 }).lean(),
      AppSettingsModel.findOne({ key: "default" }).lean(),
    ]);

    const settings = toSettingsDTO(settingsDoc);
    const wb = new ExcelJS.Workbook();
    wb.creator = settings.companyName;
    wb.created = new Date();

    // 1. SUMMARY SHEET
    const summarySheet = wb.addWorksheet("Summary");
    summarySheet.columns = [
      { header: "Metric", key: "metric", width: 32 },
      { header: "Value", key: "value", width: 24 },
    ];

    const activeSales = tickets
      .filter((t) => t.paymentStatus !== "Refund")
      .reduce((s, t) => s + t.rate, 0);
    const totalCollected = tickets.reduce((s, t) => s + t.paidAmount, 0);
    const totalPending = tickets
      .filter((t) => t.paymentStatus !== "Refund")
      .reduce((s, t) => s + Math.max(0, t.rate - t.paidAmount), 0);
    const totalRefunds = tickets.reduce((s, t) => s + (t.refundAmount || 0), 0);
    const totalCashIn = transactions
      .filter((tx) => tx.type === "Cash In")
      .reduce((s, tx) => s + tx.amount, 0);
    const totalCashOut = transactions
      .filter((tx) => tx.type === "Cash Out" || tx.type === "Cash to Bank Transfer")
      .reduce((s, tx) => s + tx.amount, 0);

    summarySheet.addRow([settings.companyName, from && to ? `${from} to ${to}` : "All Time"]);
    summarySheet.getRow(1).font = { bold: true, size: 14, color: { argb: "FF0F2547" } };
    summarySheet.addRow([settings.address || settings.companyTagline, settings.panNumber ? `PAN: ${settings.panNumber}` : ""]);
    summarySheet.addRow([]);

    const sumHeader = summarySheet.addRow(["Metric", "Amount / Count"]);
    styleHeaderRow(sumHeader);

    const summaryRows: Array<[string, number, boolean]> = [
      ["Total Tickets", tickets.length, false],
      ["Active Ticket Sales", activeSales, true],
      ["Total Collected", totalCollected, true],
      ["Pending Receivables", totalPending, true],
      ["Total Refunds", totalRefunds, true],
      ["Cash In (Dr.)", totalCashIn, true],
      ["Cash Out & Bank Transfers (Cr.)", totalCashOut, true],
      ["Active Bank / Wallet Accounts", bankAccounts.length, false],
    ];

    for (const [label, val, isMoney] of summaryRows) {
      const r = summarySheet.addRow([label, val]);
      r.getCell(1).font = { bold: true };
      if (isMoney) r.getCell(2).numFmt = NPR_NUM_FMT;
    }

    // 2. TICKETS SHEET
    const ticketSheet = wb.addWorksheet("Tickets");
    ticketSheet.columns = [
      { header: "Booking Date", key: "date", width: 14 },
      { header: "Ticket No.", key: "ticketNo", width: 16 },
      { header: "Passenger", key: "customer", width: 22 },
      { header: "Route", key: "route", width: 24 },
      { header: "Status", key: "status", width: 14 },
      { header: "Method", key: "method", width: 15 },
      { header: "Booked By", key: "bookedBy", width: 16 },
      { header: "Received By", key: "rcvdBy", width: 16 },
      { header: "Rate", key: "rate", width: 15 },
      { header: "Paid", key: "paid", width: 15 },
      { header: "Due", key: "due", width: 15 },
      { header: "Refund", key: "refund", width: 15 },
    ];
    styleHeaderRow(ticketSheet.getRow(1));

    for (const t of tickets) {
      const due = t.paymentStatus === "Refund" ? 0 : Math.max(0, t.rate - t.paidAmount);
      const r = ticketSheet.addRow({
        date: formatDDMMYYYY(t.dateOfBooking),
        ticketNo: t.ticketNumber,
        customer: t.customerName,
        route: `${t.fromLocation} - ${t.toLocation}`,
        status: t.paymentStatus,
        method: t.paymentMethod === "None" ? "" : t.paymentMethod,
        bookedBy: t.whoBooked,
        rcvdBy: t.whoReceivedPayment || "",
        rate: t.rate,
        paid: t.paidAmount,
        due,
        refund: t.refundAmount || 0,
      });
      r.getCell("rate").numFmt = NPR_NUM_FMT;
      r.getCell("paid").numFmt = NPR_NUM_FMT;
      r.getCell("due").numFmt = NPR_NUM_FMT;
      r.getCell("refund").numFmt = NPR_NUM_FMT;
    }

    const tTotalRow = ticketSheet.addRow({
      date: "TOTAL",
      rate: activeSales,
      paid: totalCollected,
      due: totalPending,
      refund: totalRefunds,
    });
    tTotalRow.eachCell((c) => {
      c.fill = TOTAL_FILL;
      c.font = { bold: true };
    });
    for (const col of ["rate", "paid", "due", "refund"]) {
      tTotalRow.getCell(col).numFmt = NPR_NUM_FMT;
    }

    // 3. LEDGER SHEET
    const ledgerSheet = wb.addWorksheet("Ledger");
    ledgerSheet.columns = [
      { header: "Date", key: "date", width: 14 },
      { header: "Voucher", key: "vch", width: 13 },
      { header: "Ledger", key: "ledger", width: 11 },
      { header: "Type", key: "type", width: 20 },
      { header: "Category", key: "cat", width: 20 },
      { header: "Particulars", key: "remarks", width: 34 },
      { header: "Staff", key: "person", width: 16 },
      { header: "Dr. (In)", key: "dr", width: 15 },
      { header: "Cr. (Out)", key: "cr", width: 15 },
    ];
    styleHeaderRow(ledgerSheet.getRow(1));

    let sumDr = 0;
    let sumCr = 0;
    for (const tx of transactions) {
      const dr = tx.type === "Cash In" || tx.type === "Bank Deposit" ? tx.amount : 0;
      const cr = tx.type === "Cash Out" || tx.type === "Bank Withdrawal" ? tx.amount : 0;
      sumDr += dr;
      sumCr += cr;
      const r = ledgerSheet.addRow({
        date: formatDDMMYYYY(tx.date),
        vch: tx.voucherNo,
        ledger: tx.ledger,
        type: tx.type,
        cat: tx.category,
        remarks: tx.remarks,
        person: tx.personName,
        dr: dr || null,
        cr: cr || null,
      });
      if (dr) r.getCell("dr").numFmt = NPR_NUM_FMT;
      if (cr) r.getCell("cr").numFmt = NPR_NUM_FMT;
    }

    const lTotalRow = ledgerSheet.addRow({ date: "TOTAL", dr: sumDr, cr: sumCr });
    lTotalRow.eachCell((c) => {
      c.fill = TOTAL_FILL;
      c.font = { bold: true };
    });
    lTotalRow.getCell("dr").numFmt = NPR_NUM_FMT;
    lTotalRow.getCell("cr").numFmt = NPR_NUM_FMT;

    const buffer = await wb.xlsx.writeBuffer();
    const filename = `bmwt-report-${from || "all"}-${to || new Date().toISOString().slice(0, 10)}.xlsx`;

    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/reports/export error:", err);
    return NextResponse.json(
      { error: "Failed to generate Excel workbook." },
      { status: 500 }
    );
  }
}
