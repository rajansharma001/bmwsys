import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireAuth } from "@/lib/auth";
import { loadVehicleBootstrapState } from "@/lib/vehicle/bootstrap";
import { buildVehiclePnLMatrix } from "@/lib/vehicle/calculations";

function safeCell(val: string | number | null | undefined): string | number {
  if (val === null || val === undefined) return "";
  if (typeof val === "number") return val;
  const s = String(val);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const sp = request.nextUrl.searchParams;
    const from = sp.get("from") || "";
    const to = sp.get("to") || "";
    const vehicleId = sp.get("vehicleId") || "";
    const driverId = sp.get("driverId") || "";
    const status = sp.get("status") || "";
    const accountId = sp.get("accountId") || "";
    const category = sp.get("category") || "";
    const payee = (sp.get("payee") || "").trim().toLowerCase();

    const state = await loadVehicleBootstrapState();

    const trips = state.trips.filter((t) => {
      if (from && t.fromDate < from) return false;
      if (to && t.fromDate > to) return false;
      if (vehicleId && t.vehicleId !== vehicleId) return false;
      if (driverId && t.driverId !== driverId) return false;
      if (status && status !== "all") {
        if (status === "pending" && t.balanceDue <= 0) return false;
        if (status !== "pending" && t.paymentStatus !== status) return false;
      }
      if (payee && !t.payeeName.toLowerCase().includes(payee)) return false;
      if (
        accountId &&
        accountId !== "all" &&
        !t.payments.some((p) => p.accountId === accountId)
      ) {
        return false;
      }
      return true;
    });

    const expenses = state.expenses.filter((e) => {
      if (from && e.date < from) return false;
      if (to && e.date > to) return false;
      if (vehicleId && e.vehicleId !== vehicleId) return false;
      if (driverId && e.driverId !== driverId) return false;
      if (category && category !== "all" && e.category !== category) return false;
      if (accountId && accountId !== "all" && e.accountId !== accountId) return false;
      return true;
    });

    const vehiclesScope = vehicleId
      ? state.vehicles.filter((v) => v.id === vehicleId)
      : state.vehicles;
    const matrix = buildVehiclePnLMatrix(vehiclesScope, trips, expenses);

    const totalRevenue = trips.reduce((s, t) => s + t.fare, 0);
    const totalCollected = trips.reduce((s, t) => s + t.paidAmount, 0);
    const totalPending = trips.reduce((s, t) => s + t.balanceDue, 0);
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = totalRevenue - totalExpenses;

    const wb = new ExcelJS.Workbook();
    wb.creator = state.settings.companyName;
    wb.created = new Date();

    const styleHeader = (ws: ExcelJS.Worksheet) => {
      const row = ws.getRow(1);
      row.font = { bold: true, color: { argb: "FFFFFFFF" } };
      row.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF0F2547" },
      };
      row.alignment = { vertical: "middle" };
      row.height = 22;
    };

    // Sheet 1: Overall P&L
    const summaryWs = wb.addWorksheet("Overall P&L");
    summaryWs.columns = [
      { header: "Metric", key: "metric", width: 32 },
      { header: "Amount (NPR)", key: "amount", width: 20 },
    ];
    const marginPct =
      totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 1000) / 10 : null;
    summaryWs.addRows([
      { metric: "Company", amount: safeCell(state.settings.companyName) },
      { metric: "Date Range", amount: safeCell(from || to ? `${from || "Start"} to ${to || "Present"}` : "All Time") },
      { metric: "Total Trips", amount: trips.length },
      { metric: "Total Revenue (Billed Fare)", amount: totalRevenue },
      { metric: "Collected (Bank)", amount: totalCollected },
      { metric: "Pending Receivables", amount: totalPending },
      { metric: "Oil / Fuel Expenses", amount: expenses.filter((e) => e.category === "Oil/Fuel").reduce((s, e) => s + e.amount, 0) },
      { metric: "Maintenance Expenses", amount: expenses.filter((e) => e.category === "Maintenance").reduce((s, e) => s + e.amount, 0) },
      { metric: "Driver Salaries", amount: expenses.filter((e) => e.category === "Salary").reduce((s, e) => s + e.amount, 0) },
      { metric: "Driver Advances", amount: expenses.filter((e) => e.category === "Advance").reduce((s, e) => s + e.amount, 0) },
      { metric: "Other Expenses", amount: expenses.filter((e) => e.category === "Other").reduce((s, e) => s + e.amount, 0) },
      { metric: "Total Expenses", amount: totalExpenses },
      { metric: "Net Profit / (Loss)", amount: netProfit },
      { metric: "Profit Margin", amount: marginPct !== null ? `${marginPct}%` : "—" },
    ]);
    styleHeader(summaryWs);
    for (let r = 5; r <= 14; r++) {
      const cell = summaryWs.getRow(r).getCell(2);
      if (typeof cell.value === "number") cell.numFmt = "#,##0";
    }
    summaryWs.getRow(13).font = { bold: true };
    summaryWs.getRow(14).font = { bold: true };

    // Sheet 2: By-Vehicle P&L
    const pnlWs = wb.addWorksheet("By-Vehicle P&L");
    pnlWs.columns = [
      { header: "Plate Number", key: "plate", width: 18 },
      { header: "Model / Type", key: "model", width: 22 },
      { header: "Trips", key: "trips", width: 10 },
      { header: "Days", key: "days", width: 10 },
      { header: "Revenue", key: "revenue", width: 15 },
      { header: "Collected", key: "collected", width: 15 },
      { header: "Pending", key: "pending", width: 15 },
      { header: "Oil/Fuel", key: "oil", width: 14 },
      { header: "Maintenance", key: "maint", width: 14 },
      { header: "Salary", key: "salary", width: 14 },
      { header: "Advance", key: "advance", width: 14 },
      { header: "Other", key: "other", width: 14 },
      { header: "Total Expenses", key: "exp", width: 16 },
      { header: "Net Profit / Loss", key: "net", width: 18 },
    ];
    for (const r of matrix) {
      pnlWs.addRow({
        plate: safeCell(r.plateNumber),
        model: safeCell(r.modelType),
        trips: r.tripCount,
        days: r.totalDays,
        revenue: r.revenue,
        collected: r.collected,
        pending: r.pending,
        oil: r.oilFuel,
        maint: r.maintenance,
        salary: r.salary,
        advance: r.advance,
        other: r.other,
        exp: r.totalExpenses,
        net: r.netProfit,
      });
    }
    const pnlTotalRow = pnlWs.addRow({
      plate: "TOTAL",
      model: "",
      trips: matrix.reduce((s, r) => s + r.tripCount, 0),
      days: matrix.reduce((s, r) => s + r.totalDays, 0),
      revenue: matrix.reduce((s, r) => s + r.revenue, 0),
      collected: matrix.reduce((s, r) => s + r.collected, 0),
      pending: matrix.reduce((s, r) => s + r.pending, 0),
      oil: matrix.reduce((s, r) => s + r.oilFuel, 0),
      maint: matrix.reduce((s, r) => s + r.maintenance, 0),
      salary: matrix.reduce((s, r) => s + r.salary, 0),
      advance: matrix.reduce((s, r) => s + r.advance, 0),
      other: matrix.reduce((s, r) => s + r.other, 0),
      exp: matrix.reduce((s, r) => s + r.totalExpenses, 0),
      net: matrix.reduce((s, r) => s + r.netProfit, 0),
    });
    pnlTotalRow.font = { bold: true };
    styleHeader(pnlWs);
    for (let c = 5; c <= 14; c++) pnlWs.getColumn(c).numFmt = "#,##0";

    const tripExpMap = new Map<string, number>();
    for (const e of state.expenses) {
      if (!e.tripId) continue;
      tripExpMap.set(e.tripId, (tripExpMap.get(e.tripId) ?? 0) + e.amount);
    }

    // Sheet 3: Trips Ledger
    const tripsWs = wb.addWorksheet("Trips");
    tripsWs.columns = [
      { header: "Trip #", key: "code", width: 13 },
      { header: "From Date", key: "from", width: 13 },
      { header: "To Date", key: "to", width: 13 },
      { header: "Days", key: "days", width: 8 },
      { header: "Vehicle", key: "veh", width: 18 },
      { header: "Driver", key: "drv", width: 18 },
      { header: "Route", key: "route", width: 24 },
      { header: "Payee", key: "payee", width: 22 },
      { header: "Contact", key: "contact", width: 15 },
      { header: "Fare", key: "fare", width: 14 },
      { header: "Paid", key: "paid", width: 14 },
      { header: "Balance Due", key: "due", width: 14 },
      { header: "Trip Expense", key: "exp", width: 14 },
      { header: "Status", key: "status", width: 12 },
      { header: "Remarks", key: "remarks", width: 28 },
    ];
    for (const t of trips) {
      tripsWs.addRow({
        code: safeCell(t.tripCode),
        from: safeCell(t.fromDate),
        to: safeCell(t.toDate),
        days: t.days,
        veh: safeCell(t.vehiclePlate),
        drv: safeCell(t.driverName),
        route: safeCell(t.route),
        payee: safeCell(t.payeeName),
        contact: safeCell(t.contactNumber),
        fare: t.fare,
        paid: t.paidAmount,
        due: t.balanceDue,
        exp: tripExpMap.get(t.id) ?? 0,
        status: safeCell(t.paymentStatus),
        remarks: safeCell(t.remarks),
      });
    }
    styleHeader(tripsWs);
    for (let c = 10; c <= 13; c++) tripsWs.getColumn(c).numFmt = "#,##0";

    // Sheet 3b: Trip Payment History
    const payWs = wb.addWorksheet("Payment History");
    payWs.columns = [
      { header: "Trip #", key: "tripCode", width: 13 },
      { header: "Vehicle", key: "veh", width: 18 },
      { header: "Payee", key: "payee", width: 22 },
      { header: "Installment #", key: "num", width: 13 },
      { header: "Paid Date", key: "paidDate", width: 13 },
      { header: "Bank Account", key: "bank", width: 22 },
      { header: "Ref #", key: "ref", width: 16 },
      { header: "Amount", key: "amt", width: 14 },
      { header: "Remaining After", key: "rem", width: 16 },
      { header: "Remarks", key: "remarks", width: 28 },
    ];
    for (const t of trips) {
      const sorted = [...(t.payments || [])].sort((a, b) => a.paidDate.localeCompare(b.paidDate));
      let running = 0;
      sorted.forEach((p, idx) => {
        running = Math.round((running + p.amount) * 100) / 100;
        payWs.addRow({
          tripCode: safeCell(t.tripCode),
          veh: safeCell(t.vehiclePlate),
          payee: safeCell(t.payeeName),
          num: idx + 1,
          paidDate: safeCell(p.paidDate),
          bank: safeCell(p.accountName || "Bank"),
          ref: safeCell(p.referenceNo),
          amt: p.amount,
          rem: Math.max(0, Math.round((t.fare - running) * 100) / 100),
          remarks: safeCell(p.remarks),
        });
      });
    }
    styleHeader(payWs);
    payWs.getColumn(8).numFmt = "#,##0";
    payWs.getColumn(9).numFmt = "#,##0";

    // Sheet 4: Expenses & Salaries
    const expWs = wb.addWorksheet("Expenses");
    expWs.columns = [
      { header: "Voucher #", key: "voucher", width: 13 },
      { header: "Trip #", key: "tripCode", width: 12 },
      { header: "Date", key: "date", width: 13 },
      { header: "Category", key: "cat", width: 15 },
      { header: "Vehicle", key: "veh", width: 18 },
      { header: "Driver", key: "drv", width: 18 },
      { header: "Amount", key: "amt", width: 14 },
      { header: "Bank Account", key: "acc", width: 22 },
      { header: "Remarks", key: "remarks", width: 28 },
    ];
    for (const e of expenses) {
      expWs.addRow({
        voucher: safeCell(e.voucherNo),
        tripCode: safeCell(e.tripCode || ""),
        date: safeCell(e.date),
        cat: safeCell(e.category),
        veh: safeCell(e.vehiclePlate || "General Overhead"),
        drv: safeCell(e.driverName),
        amt: e.amount,
        acc: safeCell(e.accountName || "Bank"),
        remarks: safeCell(e.remarks),
      });
    }
    styleHeader(expWs);
    expWs.getColumn(7).numFmt = "#,##0";

    // Sheet 5: Vehicles & Drivers Registry
    const fleetWs = wb.addWorksheet("Vehicles");
    fleetWs.columns = [
      { header: "Plate Number", key: "plate", width: 18 },
      { header: "Model / Type", key: "model", width: 24 },
      { header: "Status", key: "status", width: 15 },
      { header: "Notes", key: "notes", width: 28 },
    ];
    for (const v of state.vehicles) {
      fleetWs.addRow({
        plate: safeCell(v.plateNumber),
        model: safeCell(v.modelType),
        status: safeCell(v.status),
        notes: safeCell(v.notes),
      });
    }
    styleHeader(fleetWs);

    const drvWs = wb.addWorksheet("Drivers");
    drvWs.columns = [
      { header: "Full Name", key: "name", width: 22 },
      { header: "Phone", key: "phone", width: 16 },
      { header: "Default Vehicle", key: "veh", width: 18 },
      { header: "Status", key: "status", width: 12 },
    ];
    for (const d of state.drivers) {
      drvWs.addRow({
        name: safeCell(d.fullName),
        phone: safeCell(d.phone),
        veh: safeCell(d.defaultVehiclePlate),
        status: safeCell(d.status),
      });
    }
    styleHeader(drvWs);

    const buffer = await wb.xlsx.writeBuffer();
    const today = new Date().toISOString().slice(0, 10);
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="VMS_Fleet_Report_${today}.xlsx"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("GET /api/vehicle/export error:", err);
    return NextResponse.json(
      { error: "Failed to generate Excel export." },
      { status: 500 }
    );
  }
}
