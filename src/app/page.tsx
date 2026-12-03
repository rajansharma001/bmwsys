"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Landmark,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Ticket as TicketIcon,
  Users,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import TicketForm from "@/components/TicketForm";
import { formatDDMMYYYY, formatNPR, formatShortDate } from "@/lib/format";

export default function DashboardPage() {
  const {
    state,
    selectedDate,
    bankSummary,
    bankAccountSummaries,
    getDailyCashSummary,
    latestSystemBalance,
    saveDailyCashClosing,
    refreshData,
    pushToast,
    isSaving,
  } = useStore();

  const dailyCash = getDailyCashSummary(selectedDate);

  const syncKey = `${selectedDate}|${dailyCash.openingCash}|${dailyCash.actualClosingCash ?? ""}|${dailyCash.remarks}`;
  const [lastSyncKey, setLastSyncKey] = useState<string>(syncKey);
  const [openingInput, setOpeningInput] = useState<string>(String(dailyCash.openingCash));
  const [actualClosingInput, setActualClosingInput] = useState<string>(
    dailyCash.actualClosingCash !== null ? String(dailyCash.actualClosingCash) : ""
  );
  const [closingRemarks, setClosingRemarks] = useState<string>(dailyCash.remarks || "");

  if (lastSyncKey !== syncKey) {
    setLastSyncKey(syncKey);
    setOpeningInput(String(dailyCash.openingCash));
    setActualClosingInput(
      dailyCash.actualClosingCash !== null ? String(dailyCash.actualClosingCash) : ""
    );
    setClosingRemarks(dailyCash.remarks || "");
  }

  const todayStats = useMemo(() => {
    const todaysTickets = state.tickets.filter((t) => t.dateOfBooking === selectedDate);
    const totalSales = todaysTickets
      .filter((t) => t.paymentStatus !== "Refund")
      .reduce((sum, t) => sum + t.rate, 0);
    const paidToday = state.transactions
      .filter(
        (tx) =>
          tx.date === selectedDate &&
          tx.category === "Ticket Payment" &&
          (tx.type === "Cash In" || tx.type === "Bank Deposit")
      )
      .reduce((sum, tx) => sum + tx.amount, 0);

    const pendingCount = todaysTickets.filter(
      (t) => t.paymentStatus === "Pending" || t.paymentStatus === "Partially Paid"
    ).length;
    return { ticketCount: todaysTickets.length, totalSales, paidToday, pendingCount };
  }, [state.tickets, state.transactions, selectedDate]);

  const recentTickets = useMemo(
    () =>
      [...state.tickets]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6),
    [state.tickets]
  );

  const handleQuickClosingSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const opening = Math.max(0, Number(openingInput) || 0);
    const actual =
      actualClosingInput.trim() === "" ? null : Math.max(0, Number(actualClosingInput) || 0);
    await saveDailyCashClosing({
      date: selectedDate,
      openingCash: opening,
      actualClosingCash: actual,
      remarks: closingRemarks,
    });
  };

  const liveOpening = openingInput === "" ? dailyCash.openingCash : Number(openingInput) || 0;
  const liveExpected = liveOpening + dailyCash.totalCashIn - dailyCash.totalCashOut;
  const liveActual =
    actualClosingInput.trim() === "" ? null : Math.max(0, Number(actualClosingInput) || 0);
  const liveVariance = liveActual !== null ? liveActual - liveExpected : null;

  const needsSetup =
    (state.locations || []).length === 0 || state.staff.length === 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">
            Daily overview for <strong>{formatShortDate(selectedDate)}</strong> · Office Counter
            &amp; Bank Ledger
          </p>
        </div>
        <div className="page-actions">
          <Link href="/tickets?tab=locations" className="btn btn-secondary btn-sm">
            <MapPin size={14} /> Destinations
          </Link>
          <Link href="/tickets?tab=staff" className="btn btn-secondary btn-sm">
            <Users size={14} /> Staff
          </Link>
          <Link href="/reports" className="btn btn-primary btn-sm">
            Daily Report <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      {needsSetup && (
        <section className="setup-checklist-card" aria-label="Quick setup checklist">
          <div>
            <div style={{ fontWeight: 800, fontSize: 15, color: "var(--brand-navy)" }}>
              Quick Start Setup — Ready in 10 seconds
            </div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 3 }}>
              Add your route destinations and staff members so dropdowns are ready for quick ticket entry.
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <Link
              href="/tickets?tab=locations"
              className={`btn btn-sm ${(state.locations || []).length > 0 ? "btn-secondary" : "btn-primary"}`}
            >
              {(state.locations || []).length > 0 ? (
                <CheckCircle2 size={14} color="#0f7648" />
              ) : (
                <MapPin size={14} />
              )}
              {(state.locations || []).length > 0
                ? `${(state.locations || []).length} Destinations Ready`
                : "1. Add Destinations (From / To)"}
            </Link>
            <Link
              href="/tickets?tab=staff"
              className={`btn btn-sm ${state.staff.length > 0 ? "btn-secondary" : "btn-primary"}`}
            >
              {state.staff.length > 0 ? (
                <CheckCircle2 size={14} color="#0f7648" />
              ) : (
                <Users size={14} />
              )}
              {state.staff.length > 0
                ? `${state.staff.length} Staff Ready`
                : "2. Add Staff Members"}
            </Link>
          </div>
        </section>
      )}

      {/* 4 Summary KPI Cards (1-click navigation shortcuts) */}
      <section className="kpi-grid" aria-label="Daily key performance indicators">
        <Link href="/tickets?tab=list" className="kpi-card">
          <div className="kpi-icon blue">
            <TicketIcon size={23} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Today&apos;s Tickets</div>
            <div className="kpi-value">{todayStats.ticketCount}</div>
            <div className="kpi-meta">
              {todayStats.pendingCount > 0
                ? `${todayStats.pendingCount} pending / partial`
                : "All tickets settled"}
            </div>
          </div>
        </Link>

        <Link href="/payments" className="kpi-card">
          <div className="kpi-icon green">
            <Banknote size={23} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Today&apos;s Sales</div>
            <div className="kpi-value">{formatNPR(todayStats.totalSales)}</div>
            <div className="kpi-meta">Collected today: {formatNPR(todayStats.paidToday)}</div>
          </div>
        </Link>

        <Link href="/daily-cash" className="kpi-card">
          <div className="kpi-icon teal">
            <CreditCard size={23} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Counter Cash Balance</div>
            <div className="kpi-value">{formatNPR(dailyCash.expectedClosingCash)}</div>
            <div className="kpi-meta">
              Open {formatNPR(dailyCash.openingCash)} · Net{" "}
              {dailyCash.totalCashIn - dailyCash.totalCashOut >= 0 ? "+" : ""}
              {formatNPR(dailyCash.totalCashIn - dailyCash.totalCashOut)}
            </div>
          </div>
        </Link>

        <Link href="/balances" className="kpi-card">
          <div className="kpi-icon amber">
            <Landmark size={23} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Bank &amp; Wallet Balance</div>
            <div className="kpi-value">{formatNPR(bankSummary.closingBalance)}</div>
            <div className="kpi-meta">
              {bankAccountSummaries.length === 1
                ? bankAccountSummaries[0].account.name
                : `${bankAccountSummaries.length} active bank / wallet accounts`}
            </div>
          </div>
        </Link>
      </section>

      {/* Main 2-Column Workspace */}
      <div className="dashboard-grid">
        <div className="stack-20">
          <section className="card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <TicketIcon size={18} />
                </div>
                <div>
                  <h2 className="card-title">Ticket Entry</h2>
                  <p className="card-subtitle">
                    Unique 6–15 digit ticket number · Auto-syncs to Cash or Muktinath Bank / eSewa ledger
                  </p>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <Link href="/tickets?tab=bulk" className="btn btn-secondary btn-xs">
                  Bulk Excel Paste
                </Link>
                <Link href="/tickets" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
                  Full Ticket Desk <ArrowRight size={14} />
                </Link>
              </div>
            </div>
            <div className="card-body">
              <TicketForm compact />
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-badge navy">
                  <Lock size={18} />
                </div>
                <div>
                  <h2 className="card-title">Opening / Closing Cash</h2>
                  <p className="card-subtitle">
                    Daily counter cash reconciliation for {formatDDMMYYYY(selectedDate)}
                  </p>
                </div>
              </div>
              <Link href="/daily-cash" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
                Cash Ledger <ArrowRight size={14} />
              </Link>
            </div>
            <div className="card-body">
              <form onSubmit={handleQuickClosingSave} className="stack-14">
                <div className="form-grid-4">
                  <div className="field">
                    <label className="field-label" htmlFor="dash-opening-cash">
                      Opening Cash (Rs.)
                    </label>
                    <input
                      id="dash-opening-cash"
                      type="number"
                      min={0}
                      className="input num"
                      value={openingInput}
                      onChange={(e) => setOpeningInput(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="dash-expected-cash">
                      Expected Closing
                    </label>
                    <input
                      id="dash-expected-cash"
                      type="text"
                      className="input num"
                      value={formatNPR(liveExpected)}
                      disabled
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="dash-actual-cash">
                      Actual Count (Rs.)
                    </label>
                    <input
                      id="dash-actual-cash"
                      type="number"
                      min={0}
                      className="input num"
                      placeholder="Enter EOD count"
                      value={actualClosingInput}
                      onChange={(e) => setActualClosingInput(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="dash-closing-remarks">
                      Remarks
                    </label>
                    <input
                      id="dash-closing-remarks"
                      type="text"
                      className="input"
                      placeholder="e.g. Verified at counter"
                      value={closingRemarks}
                      onChange={(e) => setClosingRemarks(e.target.value)}
                    />
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                    Cash In:{" "}
                    <strong style={{ color: "var(--green-text)" }}>
                      +{formatNPR(dailyCash.totalCashIn)}
                    </strong>{" "}
                    · Cash Out &amp; Bank Deposit:{" "}
                    <strong style={{ color: "var(--red-text)" }}>
                      −{formatNPR(dailyCash.totalCashOut)}
                    </strong>
                    {liveVariance !== null && (
                      <>
                        {" "}
                        ·{" "}
                        <span
                          className={`badge ${
                            liveVariance === 0
                              ? "badge-green"
                              : liveVariance < 0
                              ? "badge-red"
                              : "badge-amber"
                          }`}
                        >
                          {liveVariance === 0
                            ? "Exact Match"
                            : liveVariance < 0
                            ? `Short by ${formatNPR(Math.abs(liveVariance))}`
                            : `Excess by ${formatNPR(liveVariance)}`}
                        </span>
                      </>
                    )}
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={isSaving}>
                    <Save size={14} /> Save Closing
                  </button>
                </div>
              </form>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Bank & eSewa Balances + Recent Sales + Manual System Balance */}
        <div className="stack-20">
          <section className="card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <Landmark size={18} />
                </div>
                <div>
                  <h2 className="card-title">Bank &amp; Wallet Balances</h2>
                  <p className="card-subtitle">Muktinath Bikas Bank &amp; connected wallets</p>
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <Link href="/balances?addBank=1" className="btn btn-secondary btn-xs">
                  <Plus size={13} /> Bank / eSewa
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  title="Sync from MongoDB"
                  onClick={async () => {
                    await refreshData();
                    pushToast({
                      type: "info",
                      title: "Balances synced from MongoDB",
                      description: `Total Bank/Wallet: ${formatNPR(bankSummary.closingBalance)}`,
                    });
                  }}
                >
                  <RefreshCw size={13} />
                </button>
              </div>
            </div>
            <div className="card-body stack-14">
              <div className="bank-balance-hero">
                <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)" }}>
                  Combined Bank &amp; Wallet Balance
                </div>
                <div
                  className="num"
                  style={{
                    fontSize: 30,
                    fontWeight: 800,
                    color: "var(--brand-navy)",
                    letterSpacing: "-0.025em",
                    marginTop: 4,
                  }}
                >
                  {formatNPR(bankSummary.closingBalance)}
                </div>
              </div>

              {/* Per-account quick rows */}
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {bankAccountSummaries.map((item) => (
                  <div key={item.account.id} className="bank-stat-row">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13, color: "var(--brand-navy)" }}>
                        {item.account.name}
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                        {item.account.accountType} ·{" "}
                        <span className="mono">{item.account.accountNumber}</span>
                      </div>
                    </div>
                    <div className="num" style={{ fontWeight: 800, color: "var(--brand-primary)" }}>
                      {formatNPR(item.closingBalance)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="form-grid-2">
                <div className="bank-stat-row">
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <span className="badge badge-green" style={{ padding: 4 }}>
                      <ArrowDownLeft size={13} />
                    </span>
                    <span style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 600 }}>
                      Deposits (Dr.)
                    </span>
                  </div>
                  <span className="num" style={{ fontWeight: 700, color: "var(--green-text)" }}>
                    {formatNPR(bankSummary.totalDeposits)}
                  </span>
                </div>

                <div className="bank-stat-row">
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <span className="badge badge-red" style={{ padding: 4 }}>
                      <ArrowUpRight size={13} />
                    </span>
                    <span style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 600 }}>
                      Withdrawals (Cr.)
                    </span>
                  </div>
                  <span className="num" style={{ fontWeight: 700, color: "var(--red-text)" }}>
                    {formatNPR(bankSummary.totalWithdrawals)}
                  </span>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <Link href="/balances" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
                  Open Bank Ledger &amp; Accounts <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <BookOpen size={18} />
                </div>
                <div>
                  <h2 className="card-title">Recent Ticket Sales</h2>
                  <p className="card-subtitle">Latest 6–15 digit bookings</p>
                </div>
              </div>
              <Link href="/tickets" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
                View All
              </Link>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Ticket No.</th>
                    <th>Passenger</th>
                    <th>Route</th>
                    <th className="num">Rate</th>
                    <th>Status</th>
                    <th>Method</th>
                  </tr>
                </thead>
                <tbody>
                  {recentTickets.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="empty-state" style={{ padding: "28px 16px" }}>
                        <div className="empty-state-title" style={{ marginTop: 0 }}>
                          No tickets booked yet
                        </div>
                        <div style={{ fontSize: 12.5 }}>
                          Use the Ticket Entry form on the left to record your first booking.
                        </div>
                      </td>
                    </tr>
                  ) : (
                    recentTickets.map((t) => (
                      <tr key={t.id}>
                        <td>
                          <div className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)", fontSize: 12 }}>
                            #{t.ticketNumber}
                          </div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {formatShortDate(t.dateOfBooking)}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{t.customerName}</div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            Rcvd: {t.whoReceivedPayment || "—"}
                          </div>
                        </td>
                        <td style={{ whiteSpace: "nowrap", fontSize: 12.5 }}>
                          {t.fromLocation} → {t.toLocation}
                        </td>
                        <td className="num" style={{ fontWeight: 700 }}>
                          {formatNPR(t.rate, false)}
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
                        <td>
                          <span className="badge badge-neutral">
                            {t.paymentMethod === "None"
                              ? "—"
                              : t.paymentMethod === "Bank Transfer"
                              ? "Bank"
                              : t.paymentMethod === "QR Payment"
                              ? "QR"
                              : t.paymentMethod}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card">
            <div
              className="card-body"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 14,
                flexWrap: "wrap",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: "var(--brand-navy)" }}>
                    System Balance (Manual Entry)
                  </span>
                  <span className="badge badge-neutral">Separate Record</span>
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 3 }}>
                  {latestSystemBalance
                    ? `Last recorded on ${formatDDMMYYYY(latestSystemBalance.date)} by ${latestSystemBalance.enteredBy}`
                    : "No daily manual entry yet"}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <div className="num" style={{ fontSize: 22, fontWeight: 800, color: "var(--brand-navy)" }}>
                  {latestSystemBalance ? formatNPR(latestSystemBalance.amount) : "—"}
                </div>
                <Link href="/balances" className="btn btn-secondary btn-sm">
                  Record Daily
                </Link>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
