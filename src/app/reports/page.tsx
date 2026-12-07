"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  Download,
  FileSpreadsheet,
  History,
  Printer,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Upload,
  Users,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import DateInput from "@/components/DateInput";
import { PrintFooter, PrintLetterhead } from "@/components/PrintHeader";
import {
  exportToCSV,
  formatDateTime,
  formatDDMMYYYY,
  formatNameInitials,
  formatNPR,
  formatShortDate,
} from "@/lib/format";
import { formatBSDate, getNepaliFiscalYear, getNepaliFiscalYearRange } from "@/lib/nepaliDate";

type ReportTab = "daily" | "monthly" | "compare" | "sales" | "employees" | "audit";
type ComparePreset = "month" | "7d" | "30d" | "custom";

function shiftIso(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function daysBetweenInclusive(startIso: string, endIso: string): number {
  const s = Date.parse(startIso + "T00:00:00Z");
  const e = Date.parse(endIso + "T00:00:00Z");
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 1;
  return Math.floor((e - s) / 86_400_000) + 1;
}

function getMonthRange(year: number, monthIndex0: number): { start: string; end: string } {
  const startDt = new Date(Date.UTC(year, monthIndex0, 1));
  const endDt = new Date(Date.UTC(year, monthIndex0 + 1, 0));
  const fmt = (dt: Date) =>
    `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
  return { start: fmt(startDt), end: fmt(endDt) };
}

function pctChange(curr: number, prev: number): number | null {
  if (prev === 0) return curr === 0 ? 0 : null;
  return ((curr - prev) / Math.abs(prev)) * 100;
}

export default function ReportsPage() {
  const {
    state,
    selectedDate,
    setSelectedDate,
    calendarMode,
    formatDisplayDate,
    formatRoute,
    bankSummary,
    getDailyCashSummary,
    latestSystemBalance,
    exportBackupJSON,
    importBackupJSON,
    confirmAction,
  } = useStore();

  const [activeTab, setActiveTab] = useState<ReportTab>("daily");
  const [selectedMonth, setSelectedMonth] = useState(selectedDate.slice(0, 7));
  const [reportScope, setReportScope] = useState<"daily" | "all">("daily");
  const [selectedFY, setSelectedFY] = useState<string>("all");
  const [comparePreset, setComparePreset] = useState<ComparePreset>("month");
  const [customFrom, setCustomFrom] = useState(() => `${selectedDate.slice(0, 7)}-01`);
  const [customTo, setCustomTo] = useState(() => selectedDate);
  const [syncedTopDate, setSyncedTopDate] = useState(selectedDate);

  if (syncedTopDate !== selectedDate) {
    setSyncedTopDate(selectedDate);
    setSelectedMonth(selectedDate.slice(0, 7));
    setCustomFrom(`${selectedDate.slice(0, 7)}-01`);
    setCustomTo(selectedDate);
  }
  const currentFY = getNepaliFiscalYear(selectedDate);
  const fyRange = selectedFY === "all" ? null : getNepaliFiscalYearRange(selectedFY);
  const excelHref = fyRange
    ? `/api/reports/export?from=${fyRange.start}&to=${fyRange.end}`
    : "/api/reports/export";
  const fileInputRef = useRef<HTMLInputElement>(null);

  const dailyCash = getDailyCashSummary(selectedDate);

  // Daily report data
  const dailyData = useMemo(() => {
    const tickets = state.tickets.filter((t) => t.dateOfBooking === selectedDate);
    const txns = state.transactions.filter((tx) => tx.date === selectedDate);
    const salesTotal = tickets
      .filter((t) => t.paymentStatus !== "Refund")
      .reduce((s, t) => s + t.rate, 0);
    const paidTotal = tickets.reduce((s, t) => s + t.paidAmount, 0);
    const dueTotal = tickets.reduce(
      (s, t) => s + (t.paymentStatus === "Refund" ? 0 : Math.max(0, t.rate - t.paidAmount)),
      0
    );
    return { tickets, txns, salesTotal, paidTotal, dueTotal };
  }, [state.tickets, state.transactions, selectedDate]);

  // Monthly breakdown
  const monthlyData = useMemo(() => {
    const map = new Map<
      string,
      { date: string; tickets: number; sales: number; cashIn: number; bankIn: number; expenses: number }
    >();

    for (const t of state.tickets) {
      if (!t.dateOfBooking.startsWith(selectedMonth)) continue;
      const cur = map.get(t.dateOfBooking) ?? {
        date: t.dateOfBooking,
        tickets: 0,
        sales: 0,
        cashIn: 0,
        bankIn: 0,
        expenses: 0,
      };
      cur.tickets += 1;
      if (t.paymentStatus !== "Refund") {
        cur.sales += t.rate;
      }
      map.set(t.dateOfBooking, cur);
    }

    for (const tx of state.transactions) {
      if (!tx.date.startsWith(selectedMonth)) continue;
      const cur = map.get(tx.date) ?? {
        date: tx.date,
        tickets: 0,
        sales: 0,
        cashIn: 0,
        bankIn: 0,
        expenses: 0,
      };
      if (tx.type === "Cash In") cur.cashIn += tx.amount;
      else if (tx.type === "Bank Deposit") cur.bankIn += tx.amount;
      else if (tx.type === "Cash Out" || tx.type === "Bank Withdrawal") cur.expenses += tx.amount;
      map.set(tx.date, cur);
    }

    const days = Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
    const totals = days.reduce(
      (acc, d) => ({
        tickets: acc.tickets + d.tickets,
        sales: acc.sales + d.sales,
        cashIn: acc.cashIn + d.cashIn,
        bankIn: acc.bankIn + d.bankIn,
        expenses: acc.expenses + d.expenses,
      }),
      { tickets: 0, sales: 0, cashIn: 0, bankIn: 0, expenses: 0 }
    );

    return { days, totals };
  }, [state.tickets, state.transactions, selectedMonth]);

  // Route-wise Ticket Sales Report (defaults to selectedDate / Today, toggleable to All Time)
  const routeReport = useMemo(() => {
    const map = new Map<
      string,
      { route: string; fullRoute: string; count: number; totalRate: number; collected: number; pending: number }
    >();
    for (const t of state.tickets) {
      if (reportScope === "daily" && t.dateOfBooking !== selectedDate) continue;
      const route = formatRoute(t.fromLocation, t.toLocation);
      const fullRoute = `${t.fromLocation} – ${t.toLocation}`;
      const cur = map.get(route) ?? { route, fullRoute, count: 0, totalRate: 0, collected: 0, pending: 0 };
      if (t.paymentStatus !== "Refund") {
        cur.count += 1;
        cur.totalRate += t.rate;
        cur.pending += Math.max(0, t.rate - t.paidAmount);
      }
      cur.collected += Math.max(0, t.paidAmount - (t.refundAmount || 0));
      map.set(route, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.totalRate - a.totalRate);
  }, [state.tickets, reportScope, selectedDate, formatRoute]);

  // Employee-wise Collection Report (defaults to selectedDate / Today, toggleable to All Time)
  const employeeReport = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        bookedCount: number;
        bookedValue: number;
        cashReceived: number;
        bankQrReceived: number;
        refundsHandled: number;
        totalReceived: number;
      }
    >();

    const ensure = (name: string) => {
      const clean = name.trim() || "Unassigned";
      if (!map.has(clean)) {
        map.set(clean, {
          name: clean,
          bookedCount: 0,
          bookedValue: 0,
          cashReceived: 0,
          bankQrReceived: 0,
          refundsHandled: 0,
          totalReceived: 0,
        });
      }
      return map.get(clean)!;
    };

    for (const t of state.tickets) {
      if (reportScope === "daily" && t.dateOfBooking !== selectedDate) continue;
      const booker = ensure(t.whoBooked);
      if (t.paymentStatus !== "Refund") {
        booker.bookedCount += 1;
        booker.bookedValue += t.rate;
      }
    }

    for (const tx of state.transactions) {
      if (reportScope === "daily" && tx.date !== selectedDate) continue;
      if (tx.category === "Ticket Payment") {
        const receiver = ensure(tx.recordedBy);
        if (tx.ledger === "Cash") receiver.cashReceived += tx.amount;
        else if (tx.ledger === "Bank") receiver.bankQrReceived += tx.amount;
        receiver.totalReceived += tx.amount;
      } else if (tx.category === "Customer Refund") {
        const handler = ensure(tx.recordedBy);
        handler.refundsHandled += tx.amount;
      }
    }

    return Array.from(map.values()).sort((a, b) => b.totalReceived - a.totalReceived);
  }, [state.tickets, state.transactions, reportScope, selectedDate]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await confirmAction({
      title: "Restore Backup?",
      message: `Replace all current tickets, vouchers, banks, staff, and routes with "${file.name}"?`,
      confirmLabel: "Restore",
      danger: true,
    });
    if (!ok) {
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        void importBackupJSON(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // Custom Date-Range & Period Comparison (This Month vs Last Month, 7d, 30d, Custom)
  const comparison = useMemo(() => {
    const [sy, sm] = selectedDate.split("-").map(Number);
    let currStart = selectedDate;
    let currEnd = selectedDate;
    let prevStart = selectedDate;
    let prevEnd = selectedDate;
    let currLabel = "Current";
    let prevLabel = "Previous";

    if (comparePreset === "month") {
      const currM = getMonthRange(sy, sm - 1);
      const prevM = getMonthRange(sy, sm - 2);
      currStart = currM.start;
      currEnd = currM.end;
      prevStart = prevM.start;
      prevEnd = prevM.end;
      currLabel = "This Month";
      prevLabel = "Last Month";
    } else if (comparePreset === "7d") {
      currStart = shiftIso(selectedDate, -6);
      currEnd = selectedDate;
      prevStart = shiftIso(currStart, -7);
      prevEnd = shiftIso(currStart, -1);
      currLabel = "Last 7 Days";
      prevLabel = "Prior 7 Days";
    } else if (comparePreset === "30d") {
      currStart = shiftIso(selectedDate, -29);
      currEnd = selectedDate;
      prevStart = shiftIso(currStart, -30);
      prevEnd = shiftIso(currStart, -1);
      currLabel = "Last 30 Days";
      prevLabel = "Prior 30 Days";
    } else {
      currStart = customFrom <= customTo ? customFrom : customTo;
      currEnd = customFrom <= customTo ? customTo : customFrom;
      const span = daysBetweenInclusive(currStart, currEnd);
      prevEnd = shiftIso(currStart, -1);
      prevStart = shiftIso(currStart, -span);
      currLabel = `${formatDisplayDate(currStart)} – ${formatDisplayDate(currEnd)}`;
      prevLabel = `${formatDisplayDate(prevStart)} – ${formatDisplayDate(prevEnd)}`;
    }

    const computeMetrics = (start: string, end: string) => {
      let tickets = 0;
      let sales = 0;
      let refunds = 0;
      for (const t of state.tickets) {
        if (t.dateOfBooking < start || t.dateOfBooking > end) continue;
        if (t.paymentStatus !== "Refund") {
          tickets += 1;
          sales += t.rate;
        }
        refunds += t.refundAmount || 0;
      }

      let cashIn = 0;
      let bankIn = 0;
      let expenses = 0;
      for (const tx of state.transactions) {
        if (tx.date < start || tx.date > end) continue;
        if (tx.type === "Cash In") cashIn += tx.amount;
        else if (tx.type === "Bank Deposit") bankIn += tx.amount;
        else if (tx.type === "Cash Out" || tx.type === "Bank Withdrawal") expenses += tx.amount;
      }

      const collections = cashIn + bankIn;
      const netFlow = collections - expenses;
      const avgFare = tickets > 0 ? sales / tickets : 0;

      return { tickets, sales, cashIn, bankIn, collections, refunds, expenses, netFlow, avgFare };
    };

    const curr = computeMetrics(currStart, currEnd);
    const prev = computeMetrics(prevStart, prevEnd);

    return { currStart, currEnd, prevStart, prevEnd, currLabel, prevLabel, curr, prev };
  }, [state.tickets, state.transactions, selectedDate, comparePreset, customFrom, customTo, formatDisplayDate]);

  const maxMonthlySale = Math.max(...monthlyData.days.map((d) => d.sales), 1);

  return (
    <div>
      <PrintLetterhead
        title={
          activeTab === "daily"
            ? "Daily Operations Report"
            : activeTab === "monthly"
            ? "Monthly Revenue & Cash Flow"
            : activeTab === "compare"
            ? "Period Comparison Report"
            : activeTab === "sales"
            ? "Route-Wise Sales Report"
            : activeTab === "employees"
            ? "Staff Collection Report"
            : "System Audit Trail"
        }
        subtitle={
          activeTab === "daily"
            ? formatDisplayDate(selectedDate)
            : activeTab === "monthly"
            ? `Month: ${selectedMonth}`
            : activeTab === "compare"
            ? `${comparison.currLabel} vs ${comparison.prevLabel}`
            : currentFY
        }
      />

      <div className="page-header">
        <div>
          <h1 className="page-title">Reports</h1>
          <p className="page-subtitle">
            {formatDisplayDate(selectedDate)} · {currentFY}
          </p>
        </div>
        <div className="page-actions no-print">
          <select
            className="select"
            style={{ width: "auto", minWidth: 130 }}
            aria-label="Nepali Fiscal Year"
            value={selectedFY}
            onChange={(e) => setSelectedFY(e.target.value)}
          >
            <option value="all">All Time</option>
            <option value={currentFY}>{currentFY}</option>
            <option value="FY 2082/83">FY 2082/83</option>
            <option value="FY 2081/82">FY 2081/82</option>
          </select>
          <a href={excelHref} className="btn btn-secondary btn-sm">
            <FileSpreadsheet size={14} /> Excel (.xlsx)
          </a>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
            <Printer size={14} /> Print / PDF
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="no-print" style={{ marginBottom: 18 }}>
        <div className="tabs-bar">
          <button
            type="button"
            className={`tab-btn ${activeTab === "daily" ? "active" : ""}`}
            onClick={() => setActiveTab("daily")}
          >
            <FileSpreadsheet size={15} /> Daily Report
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "monthly" ? "active" : ""}`}
            onClick={() => setActiveTab("monthly")}
          >
            <BarChart3 size={15} /> Monthly
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "compare" ? "active" : ""}`}
            onClick={() => setActiveTab("compare")}
          >
            <ArrowLeftRight size={15} /> Compare
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "sales" ? "active" : ""}`}
            onClick={() => setActiveTab("sales")}
          >
            Route Sales
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "employees" ? "active" : ""}`}
            onClick={() => setActiveTab("employees")}
          >
            <Users size={15} /> Employee Collection
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "audit" ? "active" : ""}`}
            onClick={() => setActiveTab("audit")}
          >
            <History size={15} /> Audit &amp; Backup
          </button>
        </div>
      </div>

      {/* TAB 1: DAILY REPORT */}
      {activeTab === "daily" && (
        <div className="stack-20">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Daily Report — {formatDisplayDate(selectedDate)}</h2>
              <div className="page-actions no-print">
                <DateInput
                  style={{ width: "auto" }}
                  value={selectedDate}
                  alignRight
                  onChange={(val) => val && setSelectedDate(val)}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    exportToCSV(
                      `daily-report-${selectedDate}.csv`,
                      ["Ticket No.", "Passenger", "Route", "Rate", "Paid", "Status", "Method", "Booked By", "Received By"],
                      dailyData.tickets.map((t) => [
                        t.ticketNumber,
                        t.customerName,
                        formatRoute(t.fromLocation, t.toLocation, " - "),
                        t.rate,
                        t.paidAmount,
                        t.paymentStatus,
                        t.paymentMethod,
                        t.whoBooked,
                        t.whoReceivedPayment,
                      ])
                    )
                  }
                >
                  <Download size={14} /> Export CSV
                </button>
              </div>
            </div>

            <div className="card-body stack-20">
              <div className="kpi-grid" style={{ marginBottom: 0 }}>
                <div className="formula-box">
                  <div className="kpi-label">Tickets Booked</div>
                  <div className="kpi-value">{dailyData.tickets.length}</div>
                  <div className="kpi-meta">Total value {formatNPR(dailyData.salesTotal)}</div>
                </div>
                <div className="formula-box">
                  <div className="kpi-label">Expected Closing Cash</div>
                  <div className="kpi-value">{formatNPR(dailyCash.expectedClosingCash)}</div>
                  <div className="kpi-meta">
                    Actual: {dailyCash.actualClosingCash !== null ? formatNPR(dailyCash.actualClosingCash) : "Pending count"}
                  </div>
                </div>
                <div className="formula-box">
                  <div className="kpi-label">Bank Balance</div>
                  <div className="kpi-value">{formatNPR(bankSummary.closingBalance)}</div>
                  <div className="kpi-meta">Auto-calculated closing</div>
                </div>
                <div className="formula-box">
                  <div className="kpi-label">Manual System Balance</div>
                  <div className="kpi-value">
                    {latestSystemBalance ? formatNPR(latestSystemBalance.amount) : "—"}
                  </div>
                  <div className="kpi-meta">Separate daily record</div>
                </div>
              </div>

              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Ticket No.</th>
                      <th>Passenger</th>
                      <th>Route</th>
                      <th>Who Booked</th>
                      <th>Who Received</th>
                      <th>Status</th>
                      <th>Method</th>
                      <th className="num">Rate</th>
                      <th className="num">Paid</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dailyData.tickets.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="empty-state">
                          No tickets booked on {formatDisplayDate(selectedDate)}.
                        </td>
                      </tr>
                    ) : (
                      dailyData.tickets.map((t) => (
                        <tr key={t.id}>
                          <td className="mono" style={{ fontWeight: 700 }}>{t.ticketNumber}</td>
                          <td style={{ fontWeight: 600 }}>{t.customerName}</td>
                          <td
                            className="mono"
                            style={{ fontWeight: 600, whiteSpace: "nowrap" }}
                            title={`${t.fromLocation} – ${t.toLocation}`}
                          >
                            {formatRoute(t.fromLocation, t.toLocation)}
                          </td>
                          <td className="mono" style={{ fontWeight: 600 }} title={t.whoBooked}>
                            {formatNameInitials(t.whoBooked)}
                          </td>
                          <td
                            className="mono"
                            style={{ fontWeight: 600 }}
                            title={t.whoReceivedPayment || undefined}
                          >
                            {t.whoReceivedPayment ? formatNameInitials(t.whoReceivedPayment) : "—"}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                t.paymentStatus === "Paid"
                                  ? "badge-paid"
                                  : t.paymentStatus === "Pending"
                                  ? "badge-pending"
                                  : t.paymentStatus === "Refund"
                                  ? "badge-red"
                                  : "badge-partial"
                              }`}
                            >
                              {t.paymentStatus}
                            </span>
                          </td>
                          <td>{t.paymentMethod}</td>
                          <td className="num">{formatNPR(t.rate)}</td>
                          <td className="num" style={{ fontWeight: 700, color: "var(--green-text)" }}>
                            {formatNPR(t.paidAmount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: MONTHLY REPORT */}
      {activeTab === "monthly" && (
        <div className="stack-20">
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Monthly Revenue &amp; Cash Flow Report</h2>
                <p className="card-subtitle">
                  Total Sales: <strong>{formatNPR(monthlyData.totals.sales)}</strong> across{" "}
                  <strong>{monthlyData.totals.tickets}</strong> tickets
                </p>
              </div>
              <div className="page-actions no-print">
                <input
                  type="month"
                  className="input"
                  style={{ width: "auto" }}
                  value={selectedMonth}
                  onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    exportToCSV(
                      `monthly-report-${selectedMonth}.csv`,
                      ["Date", "Tickets", "Ticket Sales", "Cash In", "Bank Deposits", "Expenses"],
                      monthlyData.days.map((d) => [
                        formatDDMMYYYY(d.date),
                        d.tickets,
                        d.sales,
                        d.cashIn,
                        d.bankIn,
                        d.expenses,
                      ])
                    )
                  }
                >
                  <Download size={14} /> Export CSV
                </button>
              </div>
            </div>

            <div className="card-body stack-20">
              {monthlyData.days.length > 0 && (
                <div className="chart-scroll-wrap" style={{ padding: "8px 0" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-end",
                      gap: 14,
                      height: 165,
                      minWidth: Math.max(monthlyData.days.length * 64, 300),
                      padding: "12px 10px 0",
                      borderBottom: "1px solid var(--border-light)",
                    }}
                  >
                    {monthlyData.days.map((d) => {
                      const heightPct = Math.max(12, Math.round((d.sales / maxMonthlySale) * 100));
                      return (
                        <div
                          key={d.date}
                          style={{
                            flex: 1,
                            maxWidth: 96,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <div className="num" style={{ fontSize: 11.5, fontWeight: 700, color: "var(--brand-navy)" }}>
                            {formatNPR(d.sales, false)}
                          </div>
                          <div
                            style={{
                              width: "100%",
                              maxWidth: 48,
                              height: `${heightPct}px`,
                              background: "linear-gradient(180deg, #1e6cf0 0%, #1044a8 100%)",
                              borderRadius: "8px 8px 0 0",
                            }}
                          />
                          <div style={{ fontSize: 11.5, color: "var(--text-muted)", paddingBottom: 6 }}>
                            {calendarMode === "BS"
                              ? formatBSDate(d.date, true).replace(/,\s*\d{4}$/, "")
                              : formatShortDate(d.date).replace(/,\s*\d{4}$/, "")}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th className="num">Tickets</th>
                      <th className="num">Ticket Sales</th>
                      <th className="num">Cash In</th>
                      <th className="num">Bank Deposits</th>
                      <th className="num">Expenses (Cash + Bank)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthlyData.days.map((d) => (
                      <tr key={d.date}>
                        <td style={{ fontWeight: 700 }}>{formatDisplayDate(d.date)}</td>
                        <td className="num">{d.tickets}</td>
                        <td className="num" style={{ fontWeight: 700 }}>{formatNPR(d.sales)}</td>
                        <td className="num" style={{ color: "var(--green-text)" }}>{formatNPR(d.cashIn)}</td>
                        <td className="num" style={{ color: "var(--blue-text)" }}>{formatNPR(d.bankIn)}</td>
                        <td className="num" style={{ color: "var(--red-text)" }}>{formatNPR(d.expenses)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2B: CUSTOM DATE-RANGE & PERIOD COMPARISON */}
      {activeTab === "compare" && (
        <div className="stack-20">
          <section className="card no-print">
            <div className="card-body" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div className="dash-mini-tabs" role="tablist" aria-label="Comparison preset">
                {(
                  [
                    { id: "month", label: "This Month vs Last" },
                    { id: "7d", label: "7 Days" },
                    { id: "30d", label: "30 Days" },
                    { id: "custom", label: "Custom" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={comparePreset === p.id}
                    className={`dash-mini-tab ${comparePreset === p.id ? "active" : ""}`}
                    onClick={() => setComparePreset(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {comparePreset === "custom" && (
                  <>
                    <DateInput
                      style={{ width: "auto" }}
                      ariaLabel="From date"
                      value={customFrom}
                      onChange={(val) => val && setCustomFrom(val)}
                    />
                    <span style={{ color: "var(--text-muted)", fontWeight: 700 }}>→</span>
                    <DateInput
                      style={{ width: "auto" }}
                      ariaLabel="To date"
                      value={customTo}
                      alignRight
                      onChange={(val) => val && setCustomTo(val)}
                    />
                  </>
                )}
                <a
                  href={`/api/reports/export?from=${comparison.currStart}&to=${comparison.currEnd}`}
                  className="btn btn-secondary btn-sm"
                >
                  <FileSpreadsheet size={14} /> Export Range
                </a>
              </div>
            </div>
          </section>

          <section className="kpi-grid" style={{ marginBottom: 0 }}>
            {(
              [
                {
                  label: "Ticket Sales",
                  curr: comparison.curr.sales,
                  prev: comparison.prev.sales,
                  meta: `${comparison.curr.tickets} vs ${comparison.prev.tickets} tickets`,
                  invertColor: false,
                },
                {
                  label: "Collections",
                  curr: comparison.curr.collections,
                  prev: comparison.prev.collections,
                  meta: `Prev ${formatNPR(comparison.prev.collections)}`,
                  invertColor: false,
                },
                {
                  label: "Expenses",
                  curr: comparison.curr.expenses,
                  prev: comparison.prev.expenses,
                  meta: `Prev ${formatNPR(comparison.prev.expenses)}`,
                  invertColor: true,
                },
                {
                  label: "Net Cash Flow",
                  curr: comparison.curr.netFlow,
                  prev: comparison.prev.netFlow,
                  meta: `Prev ${formatNPR(comparison.prev.netFlow)}`,
                  invertColor: false,
                },
              ] as const
            ).map((item) => {
              const delta = pctChange(item.curr, item.prev);
              const isGood =
                delta === null || delta === 0
                  ? null
                  : item.invertColor
                  ? delta < 0
                  : delta > 0;
              return (
                <div key={item.label} className="kpi-card">
                  <div className="kpi-body">
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                      <div className="kpi-label">{item.label}</div>
                      {delta !== null ? (
                        <span
                          className={`badge ${
                            isGood === null
                              ? "badge-neutral"
                              : isGood
                              ? "badge-green"
                              : "badge-red"
                          }`}
                        >
                          {delta > 0 ? <TrendingUp size={11} /> : delta < 0 ? <TrendingDown size={11} /> : null}
                          {delta > 0 ? "+" : ""}
                          {delta.toFixed(1)}%
                        </span>
                      ) : (
                        <span className="badge badge-blue">New</span>
                      )}
                    </div>
                    <div className="kpi-value">{formatNPR(item.curr)}</div>
                    <div className="kpi-meta">{item.meta}</div>
                  </div>
                </div>
              );
            })}
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">
                {comparison.currLabel} vs {comparison.prevLabel}
              </h2>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {formatDisplayDate(comparison.currStart)} – {formatDisplayDate(comparison.currEnd)}
              </span>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th className="num">{comparison.currLabel}</th>
                    <th className="num">{comparison.prevLabel}</th>
                    <th className="num">Difference</th>
                    <th className="num">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      { label: "Tickets Issued", curr: comparison.curr.tickets, prev: comparison.prev.tickets, money: false, invert: false },
                      { label: "Ticket Sales", curr: comparison.curr.sales, prev: comparison.prev.sales, money: true, invert: false },
                      { label: "Cash In", curr: comparison.curr.cashIn, prev: comparison.prev.cashIn, money: true, invert: false },
                      { label: "Bank / Wallet In", curr: comparison.curr.bankIn, prev: comparison.prev.bankIn, money: true, invert: false },
                      { label: "Total Collections", curr: comparison.curr.collections, prev: comparison.prev.collections, money: true, invert: false },
                      { label: "Refunds", curr: comparison.curr.refunds, prev: comparison.prev.refunds, money: true, invert: true },
                      { label: "Expenses (Cash + Bank)", curr: comparison.curr.expenses, prev: comparison.prev.expenses, money: true, invert: true },
                      { label: "Net Cash Flow", curr: comparison.curr.netFlow, prev: comparison.prev.netFlow, money: true, invert: false },
                      { label: "Avg Ticket Fare", curr: comparison.curr.avgFare, prev: comparison.prev.avgFare, money: true, invert: false },
                    ] as const
                  ).map((row) => {
                    const diff = row.curr - row.prev;
                    const pct = pctChange(row.curr, row.prev);
                    const isGood = pct === null || pct === 0 ? null : row.invert ? pct < 0 : pct > 0;
                    return (
                      <tr key={row.label}>
                        <td style={{ fontWeight: 700 }}>{row.label}</td>
                        <td className="num" style={{ fontWeight: 700 }}>
                          {row.money ? formatNPR(row.curr) : row.curr}
                        </td>
                        <td className="num" style={{ color: "var(--text-secondary)" }}>
                          {row.money ? formatNPR(row.prev) : row.prev}
                        </td>
                        <td
                          className="num"
                          style={{
                            fontWeight: 700,
                            color:
                              diff === 0
                                ? "var(--text-muted)"
                                : (row.invert ? diff < 0 : diff > 0)
                                ? "var(--green-text)"
                                : "var(--red-text)",
                          }}
                        >
                          {diff > 0 ? "+" : ""}
                          {row.money ? formatNPR(diff) : diff}
                        </td>
                        <td className="num">
                          {pct !== null ? (
                            <span
                              className={`badge ${
                                isGood === null
                                  ? "badge-neutral"
                                  : isGood
                                  ? "badge-green"
                                  : "badge-red"
                              }`}
                            >
                              {pct > 0 ? "+" : ""}
                              {pct.toFixed(1)}%
                            </span>
                          ) : (
                            <span className="badge badge-blue">New</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: TICKET SALES BY ROUTE */}
      {activeTab === "sales" && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              Route Sales {reportScope === "daily" ? `— ${formatDisplayDate(selectedDate)}` : "(All Time)"}
            </h2>
            <div className="page-actions no-print">
              <div className="dash-mini-tabs" role="tablist" aria-label="Route report scope">
                <button
                  type="button"
                  role="tab"
                  aria-selected={reportScope === "daily"}
                  className={`dash-mini-tab ${reportScope === "daily" ? "active" : ""}`}
                  onClick={() => setReportScope("daily")}
                >
                  {formatDisplayDate(selectedDate)}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={reportScope === "all"}
                  className={`dash-mini-tab ${reportScope === "all" ? "active" : ""}`}
                  onClick={() => setReportScope("all")}
                >
                  All Time
                </button>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  exportToCSV(
                    `route-sales-report-${reportScope === "daily" ? selectedDate : "all"}.csv`,
                    ["Route", "Tickets Sold", "Total Sales", "Collected", "Pending Balance"],
                    routeReport.map((r) => [r.route, r.count, r.totalRate, r.collected, r.pending])
                  )
                }
              >
                <Download size={14} /> Export CSV
              </button>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Travel Route (From – To)</th>
                  <th className="num">Tickets</th>
                  <th className="num">Total Sales</th>
                  <th className="num">Collected</th>
                  <th className="num">Pending Due</th>
                </tr>
              </thead>
              <tbody>
                {routeReport.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="empty-state">
                      No route sales for {reportScope === "daily" ? formatDisplayDate(selectedDate) : "selected period"}
                    </td>
                  </tr>
                ) : (
                  routeReport.map((r) => (
                    <tr key={r.route}>
                      <td className="mono" style={{ fontWeight: 700 }} title={r.fullRoute}>
                        {r.route}
                      </td>
                      <td className="num">{r.count}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{formatNPR(r.totalRate)}</td>
                      <td className="num" style={{ color: "var(--green-text)", fontWeight: 600 }}>
                        {formatNPR(r.collected)}
                      </td>
                      <td className="num" style={{ color: r.pending > 0 ? "var(--amber-text)" : "var(--text-muted)", fontWeight: 600 }}>
                        {r.pending > 0 ? formatNPR(r.pending) : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 4: EMPLOYEE-WISE COLLECTION */}
      {activeTab === "employees" && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              Staff Collections {reportScope === "daily" ? `— ${formatDisplayDate(selectedDate)}` : "(All Time)"}
            </h2>
            <div className="page-actions no-print">
              <div className="dash-mini-tabs" role="tablist" aria-label="Staff report scope">
                <button
                  type="button"
                  role="tab"
                  aria-selected={reportScope === "daily"}
                  className={`dash-mini-tab ${reportScope === "daily" ? "active" : ""}`}
                  onClick={() => setReportScope("daily")}
                >
                  {formatDisplayDate(selectedDate)}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={reportScope === "all"}
                  className={`dash-mini-tab ${reportScope === "all" ? "active" : ""}`}
                  onClick={() => setReportScope("all")}
                >
                  All Time
                </button>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  exportToCSV(
                    `employee-collection-report-${reportScope === "daily" ? selectedDate : "all"}.csv`,
                    ["Employee", "Active Tickets Booked", "Booked Sales Value", "Cash Received", "Bank / QR Received", "Refunds Handled", "Total Collected"],
                    employeeReport.map((e) => [
                      e.name,
                      e.bookedCount,
                      e.bookedValue,
                      e.cashReceived,
                      e.bankQrReceived,
                      e.refundsHandled,
                      e.totalReceived,
                    ])
                  )
                }
              >
                <Download size={14} /> Export CSV
              </button>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Employee Name</th>
                  <th className="num">Tickets Booked</th>
                  <th className="num">Booked Value</th>
                  <th className="num">Cash Received</th>
                  <th className="num">Bank / QR Received</th>
                  <th className="num">Refunds Handled</th>
                  <th className="num">Total Received</th>
                </tr>
              </thead>
              <tbody>
                {employeeReport.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="empty-state">
                      No staff collections for {reportScope === "daily" ? formatDisplayDate(selectedDate) : "selected period"}
                    </td>
                  </tr>
                ) : (
                  employeeReport.map((emp) => (
                    <tr key={emp.name}>
                      <td className="mono" style={{ fontWeight: 700 }} title={emp.name}>
                        {formatNameInitials(emp.name)}
                      </td>
                      <td className="num">{emp.bookedCount}</td>
                      <td className="num">{formatNPR(emp.bookedValue)}</td>
                      <td className="num" style={{ fontWeight: 700, color: "var(--green-text)" }}>
                        {formatNPR(emp.cashReceived)}
                      </td>
                      <td className="num" style={{ fontWeight: 600, color: "var(--blue-text)" }}>
                        {formatNPR(emp.bankQrReceived)}
                      </td>
                      <td className="num" style={{ fontWeight: 600, color: emp.refundsHandled > 0 ? "var(--red-text)" : "var(--text-muted)" }}>
                        {emp.refundsHandled > 0 ? `−${formatNPR(emp.refundsHandled)}` : "—"}
                      </td>
                      <td className="num" style={{ fontWeight: 800, color: "var(--brand-navy)" }}>
                        {formatNPR(emp.totalReceived)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 5: AUDIT HISTORY & BACKUP */}
      {activeTab === "audit" && (
        <div className="stack-20">
          <section className="card no-print">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <ShieldCheck size={17} />
                </div>
                <h2 className="card-title">Backup &amp; Restore</h2>
              </div>
            </div>
            <div className="card-body" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={exportBackupJSON}>
                <Download size={14} /> Export JSON Backup
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} /> Restore Backup
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                style={{ display: "none" }}
                onChange={handleImportFile}
              />
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Audit Log ({state.auditLogs.length})</h2>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Employee</th>
                    <th>Action</th>
                    <th>Module</th>
                    <th>Activity Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {state.auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="mono" style={{ fontSize: 12, whiteSpace: "nowrap", color: "var(--text-muted)" }}>
                        {formatDateTime(log.timestamp)}
                      </td>
                      <td>
                        <div className="mono" style={{ fontWeight: 700 }} title={log.user}>
                          {formatNameInitials(log.user)}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{log.role}</div>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            log.action === "CREATE"
                              ? "badge-green"
                              : log.action === "DELETE"
                              ? "badge-red"
                              : log.action === "PAYMENT"
                              ? "badge-blue"
                              : "badge-amber"
                          }`}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td style={{ fontWeight: 600 }}>{log.module}</td>
                      <td style={{ color: "var(--text-secondary)" }}>{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
      <PrintFooter />
    </div>
  );
}
