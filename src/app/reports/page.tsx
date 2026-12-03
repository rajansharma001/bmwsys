"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  History,
  Printer,
  ShieldCheck,
  Upload,
  Users,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import {
  exportToCSV,
  formatDateTime,
  formatDDMMYYYY,
  formatNPR,
  formatShortDate,
} from "@/lib/format";

type ReportTab = "daily" | "monthly" | "sales" | "employees" | "audit";

export default function ReportsPage() {
  const {
    state,
    selectedDate,
    setSelectedDate,
    bankSummary,
    getDailyCashSummary,
    latestSystemBalance,
    exportBackupJSON,
    importBackupJSON,
  } = useStore();

  const [activeTab, setActiveTab] = useState<ReportTab>("daily");
  const [selectedMonth, setSelectedMonth] = useState(selectedDate.slice(0, 7));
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

  // Route-wise Ticket Sales Report (excludes refunded value & deducts issued refunds from collected)
  const routeReport = useMemo(() => {
    const map = new Map<
      string,
      { route: string; count: number; totalRate: number; collected: number; pending: number }
    >();
    for (const t of state.tickets) {
      const route = `${t.fromLocation} – ${t.toLocation}`;
      const cur = map.get(route) ?? { route, count: 0, totalRate: 0, collected: 0, pending: 0 };
      if (t.paymentStatus !== "Refund") {
        cur.count += 1;
        cur.totalRate += t.rate;
        cur.pending += Math.max(0, t.rate - t.paidAmount);
      }
      cur.collected += Math.max(0, t.paidAmount - (t.refundAmount || 0));
      map.set(route, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.totalRate - a.totalRate);
  }, [state.tickets]);

  // Employee-wise Collection Report (tracks Who Booked vs Who Received Payment & Refunds separately!)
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
      const booker = ensure(t.whoBooked);
      if (t.paymentStatus !== "Refund") {
        booker.bookedCount += 1;
        booker.bookedValue += t.rate;
      }
    }

    for (const tx of state.transactions) {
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
  }, [state.tickets, state.transactions]);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !window.confirm(
        `Restore backup from "${file.name}"? This will replace current tickets, ledger entries, banks, staff, and locations with the backup file.`
      )
    ) {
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

  const maxMonthlySale = Math.max(...monthlyData.days.map((d) => d.sales), 1);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Reports, Audit Trail &amp; Backup</h1>
          <p className="page-subtitle">
            Daily &amp; monthly summaries, employee-wise collections, printable PDF reports, Excel exports, and data backups
          </p>
        </div>
        <div className="page-actions no-print">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
            <Printer size={14} /> Print / Save PDF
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
            <BarChart3 size={15} /> Monthly Report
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
              <div>
                <h2 className="card-title">
                  Daily Operations &amp; Cash Report — {formatShortDate(selectedDate)}
                </h2>
                <p className="card-subtitle">
                  {state.settings.companyName} · Printable End-of-Day Summary
                </p>
              </div>
              <div className="page-actions no-print">
                <input
                  type="date"
                  className="input"
                  style={{ width: "auto" }}
                  value={selectedDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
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
                        `${t.fromLocation} - ${t.toLocation}`,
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
                          No tickets booked on {formatDDMMYYYY(selectedDate)}.
                        </td>
                      </tr>
                    ) : (
                      dailyData.tickets.map((t) => (
                        <tr key={t.id}>
                          <td className="mono" style={{ fontWeight: 700 }}>{t.ticketNumber}</td>
                          <td style={{ fontWeight: 600 }}>{t.customerName}</td>
                          <td>{t.fromLocation} – {t.toLocation}</td>
                          <td>{t.whoBooked}</td>
                          <td>{t.whoReceivedPayment || "—"}</td>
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
                            {formatShortDate(d.date).replace(/,\s*\d{4}$/, "")}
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
                        <td style={{ fontWeight: 700 }}>{formatDDMMYYYY(d.date)}</td>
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

      {/* TAB 3: TICKET SALES BY ROUTE */}
      {activeTab === "sales" && (
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Ticket Sales Report by Route</h2>
              <p className="card-subtitle">Revenue, collections, and outstanding receivables per corridor</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm no-print"
              onClick={() =>
                exportToCSV(
                  `route-sales-report.csv`,
                  ["Route", "Tickets Sold", "Total Sales", "Collected", "Pending Balance"],
                  routeReport.map((r) => [r.route, r.count, r.totalRate, r.collected, r.pending])
                )
              }
            >
              <Download size={14} /> Export CSV
            </button>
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
                {routeReport.map((r) => (
                  <tr key={r.route}>
                    <td style={{ fontWeight: 700 }}>{r.route}</td>
                    <td className="num">{r.count}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{formatNPR(r.totalRate)}</td>
                    <td className="num" style={{ color: "var(--green-text)", fontWeight: 600 }}>
                      {formatNPR(r.collected)}
                    </td>
                    <td className="num" style={{ color: r.pending > 0 ? "var(--amber-text)" : "var(--text-muted)", fontWeight: 600 }}>
                      {r.pending > 0 ? formatNPR(r.pending) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 4: EMPLOYEE-WISE COLLECTION */}
      {activeTab === "employees" && (
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Employee-Wise Booking &amp; Payment Collection</h2>
              <p className="card-subtitle">
                Separately tracks tickets booked (<strong>Who Booked</strong>) vs. actual money received (<strong>Who Received Payment</strong>)
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm no-print"
              onClick={() =>
                exportToCSV(
                  `employee-collection-report.csv`,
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
                {employeeReport.map((emp) => (
                  <tr key={emp.name}>
                    <td style={{ fontWeight: 700 }}>{emp.name}</td>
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
                ))}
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
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <h2 className="card-title">Backup &amp; Restore</h2>
                  <p className="card-subtitle">
                    Download a full MongoDB JSON backup snapshot or restore from a previously exported backup file
                  </p>
                </div>
              </div>
            </div>
            <div className="card-body" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-primary" onClick={exportBackupJSON}>
                <Download size={15} /> Download MongoDB JSON Backup
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={15} /> Restore Backup JSON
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
              <div>
                <h2 className="card-title">System Audit History ({state.auditLogs.length})</h2>
                <p className="card-subtitle">
                  Tracks every employee creation, edit, payment collection, cash closing, and deletion
                </p>
              </div>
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
                        <div style={{ fontWeight: 600 }}>{log.user}</div>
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
    </div>
  );
}
