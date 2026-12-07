"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Landmark,
  MapPin,
  PieChart,
  Plus,
  RefreshCw,
  Ticket as TicketIcon,
  Users,
  Vault,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatBankInitials, formatDateTime, formatNPR, formatShortDate, formatUpdatedTime } from "@/lib/format";
import { formatBSDate } from "@/lib/nepaliDate";

function shiftIsoDate(isoDate: string, daysDelta: number): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + daysDelta));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatAxisLabel(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[Number(parts[1]) - 1] ?? parts[1]} ${Number(parts[2])}`;
}

function formatCompactNPR(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 100000) return `${sign}${(abs / 100000).toFixed(abs >= 1000000 ? 0 : 1)}L`;
  if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return `${sign}${Math.round(abs)}`;
}

type MixPeriod = "today" | "month" | "all";
type TicketTab = "recent" | "today" | "pending";
type RightTab = "vouchers" | "routes";

const METHOD_COLORS: Record<string, string> = {
  Cash: "#108550",
  "Bank Transfer": "#1a63e0",
  eSewa: "#0f9d58",
  "QR Payment": "#0e7c8a",
  Pending: "#d97706",
};

export default function DashboardPage() {
  const {
    state,
    selectedDate,
    calendarMode,
    formatDisplayDate,
    formatRoute,
    bankSummary,
    bankAccountSummaries,
    getDailyCashSummary,
    latestSystemBalance,
    pendingTicketsCount,
    totalPendingReceivables,
    refreshData,
    pushToast,
  } = useStore();

  const [mixPeriod, setMixPeriod] = useState<MixPeriod>("today");
  const [ticketTab, setTicketTab] = useState<TicketTab>("today");
  const [rightTab, setRightTab] = useState<RightTab>("vouchers");
  const [activeDayIso, setActiveDayIso] = useState<string | null>(null);
  const [syncedTopDate, setSyncedTopDate] = useState<string>(selectedDate);
  const [isRefreshing, setIsRefreshing] = useState(false);

  if (syncedTopDate !== selectedDate) {
    setSyncedTopDate(selectedDate);
    setActiveDayIso(null);
  }

  const dailyCash = getDailyCashSummary(selectedDate);

  // Selected-date (default: Today) KPIs
  const todayStats = useMemo(() => {
    const todaysTickets = state.tickets.filter((t) => t.dateOfBooking === selectedDate);
    const activeTickets = todaysTickets.filter((t) => t.paymentStatus !== "Refund");
    const totalSales = activeTickets.reduce((sum, t) => sum + t.rate, 0);
    let pendingDue = 0;
    let pendingCount = 0;
    for (const t of activeTickets) {
      if (t.paymentStatus === "Paid") continue;
      const due = Math.max(0, t.rate - t.paidAmount);
      if (due > 0) {
        pendingDue += due;
        pendingCount += 1;
      }
    }

    let collectedToday = 0;
    let dayBankDeposits = 0;
    let dayBankWithdrawals = 0;

    for (const tx of state.transactions) {
      if (tx.date !== selectedDate) continue;
      if (
        tx.category === "Ticket Payment" &&
        (tx.type === "Cash In" || tx.type === "Bank Deposit")
      ) {
        collectedToday += tx.amount;
      }
      if (tx.type === "Bank Deposit" || tx.type === "Cash to Bank Transfer") {
        dayBankDeposits += tx.amount;
      } else if (tx.type === "Bank Withdrawal") {
        dayBankWithdrawals += tx.amount;
      }
    }

    const collectionPct = totalSales > 0 ? Math.min(100, Math.round((collectedToday / totalSales) * 100)) : 0;

    return {
      ticketCount: todaysTickets.length,
      totalSales,
      collectedToday,
      collectionPct,
      pendingDue,
      pendingCount,
      dayBankDeposits,
      dayBankWithdrawals,
      dayBankNet: dayBankDeposits - dayBankWithdrawals,
    };
  }, [state.tickets, state.transactions, selectedDate]);

  const selectedSystemBalance = useMemo(() => {
    const upToDate = state.systemBalances
      .filter((s) => s.date <= selectedDate)
      .sort((a, b) => b.date.localeCompare(a.date));
    return upToDate[0] ?? latestSystemBalance;
  }, [state.systemBalances, selectedDate, latestSystemBalance]);

  // 7-day trend ending on selectedDate
  const sevenDaySeries = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => shiftIsoDate(selectedDate, i - 6));
    const salesMap = new Map<string, { sales: number; tickets: number }>();
    const collMap = new Map<string, number>();

    for (const d of days) {
      salesMap.set(d, { sales: 0, tickets: 0 });
      collMap.set(d, 0);
    }

    for (const t of state.tickets) {
      const bucket = salesMap.get(t.dateOfBooking);
      if (!bucket) continue;
      bucket.tickets += 1;
      if (t.paymentStatus !== "Refund") {
        bucket.sales += t.rate;
      }
    }

    for (const tx of state.transactions) {
      if (!collMap.has(tx.date)) continue;
      if (
        tx.category === "Ticket Payment" &&
        (tx.type === "Cash In" || tx.type === "Bank Deposit")
      ) {
        collMap.set(tx.date, (collMap.get(tx.date) || 0) + tx.amount);
      }
    }

    return days.map((date) => {
      const s = salesMap.get(date) || { sales: 0, tickets: 0 };
      return {
        date,
        label:
          calendarMode === "BS"
            ? formatBSDate(date, true).replace(/,\s*\d{4}$/, "")
            : formatAxisLabel(date),
        sales: s.sales,
        collected: collMap.get(date) || 0,
        tickets: s.tickets,
      };
    });
  }, [state.tickets, state.transactions, selectedDate, calendarMode]);

  const sevenDayTotals = useMemo(() => {
    const sales = sevenDaySeries.reduce((s, d) => s + d.sales, 0);
    const collected = sevenDaySeries.reduce((s, d) => s + d.collected, 0);
    const tickets = sevenDaySeries.reduce((s, d) => s + d.tickets, 0);
    const maxVal = Math.max(
      1000,
      ...sevenDaySeries.map((d) => Math.max(d.sales, d.collected))
    );
    return { sales, collected, tickets, maxVal };
  }, [sevenDaySeries]);

  const focusedDay = useMemo(() => {
    const target = activeDayIso || selectedDate;
    return sevenDaySeries.find((d) => d.date === target) || sevenDaySeries[sevenDaySeries.length - 1];
  }, [activeDayIso, selectedDate, sevenDaySeries]);

  // Payment Mix
  const paymentMix = useMemo(() => {
    const monthPrefix = selectedDate.slice(0, 7);
    const filtered = state.tickets.filter((t) => {
      if (t.paymentStatus === "Refund") return false;
      if (mixPeriod === "today") return t.dateOfBooking === selectedDate;
      if (mixPeriod === "month") return t.dateOfBooking.startsWith(monthPrefix);
      return true;
    });

    const buckets: Record<string, { label: string; amount: number; count: number; color: string }> = {
      Cash: { label: "Cash", amount: 0, count: 0, color: METHOD_COLORS.Cash },
      "Bank Transfer": { label: "Bank", amount: 0, count: 0, color: METHOD_COLORS["Bank Transfer"] },
      eSewa: { label: "eSewa", amount: 0, count: 0, color: METHOD_COLORS.eSewa },
      "QR Payment": { label: "QR", amount: 0, count: 0, color: METHOD_COLORS["QR Payment"] },
      Pending: { label: "Unpaid", amount: 0, count: 0, color: METHOD_COLORS.Pending },
    };

    for (const t of filtered) {
      const paid = Math.max(0, Math.min(t.paidAmount, t.rate));
      const due = Math.max(0, t.rate - paid);
      if (paid > 0) {
        const key = buckets[t.paymentMethod] ? t.paymentMethod : "Cash";
        buckets[key].amount += paid;
        buckets[key].count += 1;
      }
      if (due > 0) {
        buckets.Pending.amount += due;
        buckets.Pending.count += 1;
      }
    }

    const rows = Object.values(buckets).filter((r) => r.amount > 0);
    const total = rows.reduce((sum, r) => sum + r.amount, 0);
    return { rows, total, ticketCount: filtered.length };
  }, [state.tickets, selectedDate, mixPeriod]);

  // Ticket table rows
  const displayedTickets = useMemo(() => {
    let list = state.tickets;
    if (ticketTab === "today") {
      list = list.filter((t) => t.dateOfBooking === selectedDate);
    } else if (ticketTab === "pending") {
      list = list.filter(
        (t) => t.paymentStatus === "Pending" || t.paymentStatus === "Partially Paid"
      );
    }
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 7);
  }, [state.tickets, ticketTab, selectedDate]);

  // Selected-date vouchers (sorted by updated time DESC)
  const recentVouchers = useMemo(
    () =>
      state.transactions
        .filter((tx) => tx.date === selectedDate)
        .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt))
        .slice(0, 7),
    [state.transactions, selectedDate]
  );

  // Selected-date top routes
  const topRoutes = useMemo(() => {
    const map = new Map<string, { route: string; fullRoute: string; sales: number; count: number }>();
    for (const t of state.tickets) {
      if (t.dateOfBooking !== selectedDate) continue;
      if (t.paymentStatus === "Refund") continue;
      const route = formatRoute(t.fromLocation, t.toLocation, " → ");
      const fullRoute = `${t.fromLocation} → ${t.toLocation}`;
      const existing = map.get(route) || { route, fullRoute, sales: 0, count: 0 };
      existing.sales += t.rate;
      existing.count += 1;
      map.set(route, existing);
    }
    const sorted = [...map.values()].sort((a, b) => b.sales - a.sales).slice(0, 6);
    const maxSales = sorted[0]?.sales || 1;
    return { sorted, maxSales };
  }, [state.tickets, selectedDate, formatRoute]);

  const needsSetup = (state.locations || []).length === 0 || state.staff.length === 0;

  const cashStatusBadge = !dailyCash.isClosed
    ? { cls: "badge-blue", label: "Open" }
    : dailyCash.variance === 0
    ? { cls: "badge-green", label: "Balanced" }
    : (dailyCash.variance ?? 0) < 0
    ? { cls: "badge-red", label: `Short ${formatNPR(Math.abs(dailyCash.variance ?? 0))}` }
    : { cls: "badge-amber", label: `Excess ${formatNPR(dailyCash.variance ?? 0)}` };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshData();
    setIsRefreshing(false);
    pushToast({ type: "info", title: "Data refreshed" });
  };

  // SVG chart geometry
  const chartW = 540;
  const chartH = 200;
  const padL = 44;
  const padR = 12;
  const padT = 14;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const groupW = plotW / sevenDaySeries.length;
  const barW = Math.min(20, groupW * 0.28);

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">
            {calendarMode === "BS"
              ? `${formatBSDate(selectedDate, true)} BS · ${formatShortDate(selectedDate)}`
              : formatShortDate(selectedDate)}
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw size={14} /> {isRefreshing ? "Syncing..." : "Refresh"}
          </button>
          <Link href="/reports" className="btn btn-secondary btn-sm">
            Reports
          </Link>
          <Link href="/tickets?tab=entry" className="btn btn-primary btn-sm">
            <Plus size={14} /> New Ticket
          </Link>
        </div>
      </div>

      {needsSetup && (
        <section className="setup-checklist-card" aria-label="Setup">
          <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--brand-navy)" }}>
            Setup required
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Link
              href="/tickets?tab=locations"
              className={`btn btn-xs ${(state.locations || []).length > 0 ? "btn-secondary" : "btn-primary"}`}
            >
              {(state.locations || []).length > 0 ? (
                <CheckCircle2 size={13} color="#0f7648" />
              ) : (
                <MapPin size={13} />
              )}
              {(state.locations || []).length > 0
                ? `${(state.locations || []).length} Routes`
                : "Add Routes"}
            </Link>
            <Link
              href="/tickets?tab=staff"
              className={`btn btn-xs ${state.staff.length > 0 ? "btn-secondary" : "btn-primary"}`}
            >
              {state.staff.length > 0 ? (
                <CheckCircle2 size={13} color="#0f7648" />
              ) : (
                <Users size={13} />
              )}
              {state.staff.length > 0 ? `${state.staff.length} Staff` : "Add Staff"}
            </Link>
          </div>
        </section>
      )}

      {/* Row 1: 4 Executive KPI Cards */}
      <section className="kpi-grid" aria-label="Key financial metrics">
        <Link href="/tickets?tab=list" className="kpi-card">
          <div className="kpi-icon blue">
            <Banknote size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Today&apos;s Sales</div>
            <div className="kpi-value">{formatNPR(todayStats.totalSales)}</div>
            <div className="kpi-meta">
              <span>{todayStats.ticketCount} tickets</span>
              <span>·</span>
              <span style={{ color: "var(--green-text)", fontWeight: 600 }}>
                {todayStats.collectionPct}% collected
              </span>
            </div>
          </div>
        </Link>

        <Link href="/payments" className="kpi-card">
          <div className={`kpi-icon ${todayStats.pendingDue > 0 ? "amber" : "green"}`}>
            <AlertCircle size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Pending Dues</div>
            <div className="kpi-value">{formatNPR(todayStats.pendingDue)}</div>
            <div className="kpi-meta">
              <span>{todayStats.pendingCount > 0 ? `${todayStats.pendingCount} unsettled` : "All settled"}</span>
              {totalPendingReceivables > 0 && (
                <>
                  <span>·</span>
                  <span>All {formatNPR(totalPendingReceivables)}</span>
                </>
              )}
            </div>
          </div>
        </Link>

        <Link href="/daily-cash" className="kpi-card">
          <div className="kpi-icon teal">
            <Vault size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Counter Cash</div>
            <div className="kpi-value">{formatNPR(dailyCash.expectedClosingCash)}</div>
            <div className="kpi-meta">
              <span>{cashStatusBadge.label}</span>
              <span>·</span>
              <span>
                {dailyCash.totalCashIn - dailyCash.totalCashOut >= 0 ? "+" : ""}
                {formatNPR(dailyCash.totalCashIn - dailyCash.totalCashOut)}
              </span>
            </div>
          </div>
        </Link>

        <Link href="/balances" className="kpi-card">
          <div className="kpi-icon green">
            <Landmark size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Bank &amp; Wallets</div>
            <div className="kpi-value">{formatNPR(bankSummary.closingBalance)}</div>
            <div className="kpi-meta">
              <span>
                {bankAccountSummaries.length}{" "}
                {bankAccountSummaries.length === 1 ? "account" : "accounts"}
              </span>
              <span>·</span>
              <span>
                {todayStats.dayBankNet >= 0 ? "+" : ""}
                {formatNPR(todayStats.dayBankNet)}
              </span>
            </div>
          </div>
        </Link>
      </section>

      {/* Row 2: Analytics (7-Day Trend + Payment Mix) */}
      <div className="dash-analytics-grid">
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge">
                <BarChart3 size={17} />
              </div>
              <h2 className="card-title">7-Day Sales &amp; Collections</h2>
            </div>
            <div className="dash-legend">
              <span className="dash-legend-item">
                <span className="dash-legend-dot" style={{ background: "#1a63e0" }} />
                Sales
              </span>
              <span className="dash-legend-item">
                <span className="dash-legend-dot" style={{ background: "#108550" }} />
                Collected
              </span>
            </div>
          </div>
          <div className="card-body">
            <div className="dash-metric-strip">
              <div className="dash-metric-tile">
                <div className="dash-metric-label">7-Day Sales</div>
                <div className="dash-metric-val">{formatNPR(sevenDayTotals.sales)}</div>
              </div>
              <div className="dash-metric-tile">
                <div className="dash-metric-label">7-Day Collected</div>
                <div className="dash-metric-val" style={{ color: "var(--green-text)" }}>
                  {formatNPR(sevenDayTotals.collected)}
                </div>
              </div>
              <div className="dash-metric-tile">
                <div className="dash-metric-label">Tickets</div>
                <div className="dash-metric-val">{sevenDayTotals.tickets}</div>
              </div>
            </div>

            {focusedDay && (
              <div className="dash-chart-readout">
                <strong style={{ color: "var(--brand-navy)" }}>{focusedDay.label}</strong>
                <span>
                  Sales: <strong className="num">{formatNPR(focusedDay.sales)}</strong>
                </span>
                <span>
                  Collected:{" "}
                  <strong className="num" style={{ color: "var(--green-text)" }}>
                    {formatNPR(focusedDay.collected)}
                  </strong>
                </span>
                <span>
                  Tickets: <strong className="num">{focusedDay.tickets}</strong>
                </span>
              </div>
            )}

            <div className="chart-scroll-wrap" style={{ marginTop: "auto" }}>
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                style={{ width: "100%", height: "auto", display: "block", minWidth: 360 }}
                role="img"
                aria-label="7-day sales and collections chart"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
                  const y = padT + plotH * (1 - tick);
                  const val = sevenDayTotals.maxVal * tick;
                  return (
                    <g key={tick}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={chartW - padR}
                        y2={y}
                        stroke="var(--border-light)"
                        strokeDasharray={tick === 0 ? undefined : "3 3"}
                      />
                      <text
                        x={padL - 7}
                        y={y + 3.5}
                        textAnchor="end"
                        fontSize="10"
                        fill="var(--text-muted)"
                        fontWeight="600"
                      >
                        {tick === 0 ? "0" : formatCompactNPR(val)}
                      </text>
                    </g>
                  );
                })}

                {sevenDaySeries.map((day, idx) => {
                  const cx = padL + idx * groupW + groupW / 2;
                  const salesH = (day.sales / sevenDayTotals.maxVal) * plotH;
                  const collH = (day.collected / sevenDayTotals.maxVal) * plotH;
                  const isActive = focusedDay?.date === day.date;

                  return (
                    <g
                      key={day.date}
                      style={{ cursor: "pointer" }}
                      onMouseEnter={() => setActiveDayIso(day.date)}
                      onClick={() => setActiveDayIso(day.date)}
                    >
                      {isActive && (
                        <rect
                          x={padL + idx * groupW + 3}
                          y={padT}
                          width={groupW - 6}
                          height={plotH}
                          rx={6}
                          fill="var(--brand-primary-soft)"
                        />
                      )}
                      <rect
                        x={cx - barW - 2}
                        y={padT + plotH - Math.max(salesH, day.sales > 0 ? 3 : 0)}
                        width={barW}
                        height={Math.max(salesH, day.sales > 0 ? 3 : 0)}
                        rx={4}
                        fill="#3b82f6"
                        opacity={isActive ? 1 : 0.85}
                      />
                      <rect
                        x={cx + 2}
                        y={padT + plotH - Math.max(collH, day.collected > 0 ? 3 : 0)}
                        width={barW}
                        height={Math.max(collH, day.collected > 0 ? 3 : 0)}
                        rx={4}
                        fill="#10b981"
                        opacity={isActive ? 1 : 0.85}
                      />
                      <text
                        x={cx}
                        y={chartH - 8}
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight={isActive ? "700" : "600"}
                        fill={isActive ? "var(--brand-navy)" : "var(--text-muted)"}
                      >
                        {day.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge navy">
                <PieChart size={17} />
              </div>
              <h2 className="card-title">Payment Mix</h2>
            </div>
            <div className="dash-mini-tabs" role="tablist" aria-label="Payment mix period">
              {(
                [
                  { id: "today", label: "Today" },
                  { id: "month", label: "Month" },
                  { id: "all", label: "All" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={mixPeriod === tab.id}
                  className={`dash-mini-tab ${mixPeriod === tab.id ? "active" : ""}`}
                  onClick={() => setMixPeriod(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <div className="card-body stack-14">
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
              <div className="num" style={{ fontSize: 24, fontWeight: 800, color: "var(--brand-navy)" }}>
                {formatNPR(paymentMix.total)}
              </div>
              <span className="badge badge-neutral">{paymentMix.ticketCount} tickets</span>
            </div>

            <div className="dash-stacked-bar" aria-hidden="true">
              {paymentMix.rows.map((row) => (
                <div
                  key={row.label}
                  className="dash-stacked-seg"
                  style={{
                    width: `${paymentMix.total > 0 ? (row.amount / paymentMix.total) * 100 : 0}%`,
                    background: row.color,
                  }}
                />
              ))}
            </div>

            {paymentMix.rows.length === 0 ? (
              <div className="empty-state" style={{ padding: "28px 12px" }}>
                <div style={{ fontSize: 13 }}>No sales data</div>
              </div>
            ) : (
              <div className="dash-breakdown-list">
                {paymentMix.rows.map((row) => {
                  const pct = paymentMix.total > 0 ? Math.round((row.amount / paymentMix.total) * 100) : 0;
                  return (
                    <div key={row.label} className="dash-breakdown-row">
                      <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                        <span
                          className="dash-legend-dot"
                          style={{ background: row.color, width: 10, height: 10 }}
                        />
                        <span style={{ fontWeight: 700, fontSize: 13, color: "var(--brand-navy)" }}>
                          {row.label}
                        </span>
                        <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                          ({row.count})
                        </span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ fontSize: 11.5, color: "var(--text-muted)", fontWeight: 600 }}>
                          {pct}%
                        </span>
                        <span className="num" style={{ fontWeight: 800, fontSize: 13 }}>
                          {formatNPR(row.amount)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Row 3: Liquidity & Reconciliation (Counter Cash + Bank & Wallets) */}
      <div className="dash-liquidity-grid">
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge navy">
                <Vault size={17} />
              </div>
              <h2 className="card-title">Counter Cash</h2>
              <span className={`badge ${cashStatusBadge.cls}`}>{cashStatusBadge.label}</span>
            </div>
            <Link href="/daily-cash" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
              Cash Desk <ArrowRight size={14} />
            </Link>
          </div>
          <div className="card-body">
            <div className="formula-box">
              <div className="formula-row">
                <span style={{ color: "var(--text-secondary)" }}>Opening Cash</span>
                <span className="num" style={{ fontWeight: 700 }}>
                  {formatNPR(dailyCash.openingCash)}
                </span>
              </div>
              <div className="formula-row">
                <span style={{ color: "var(--text-secondary)" }}>Ticket Cash In</span>
                <span className="num" style={{ fontWeight: 700, color: "var(--green-text)" }}>
                  +{formatNPR(dailyCash.ticketCashIn)}
                </span>
              </div>
              {dailyCash.otherCashIn > 0 && (
                <div className="formula-row">
                  <span style={{ color: "var(--text-secondary)" }}>Other Cash In</span>
                  <span className="num" style={{ fontWeight: 700, color: "var(--green-text)" }}>
                    +{formatNPR(dailyCash.otherCashIn)}
                  </span>
                </div>
              )}
              <div className="formula-row">
                <span style={{ color: "var(--text-secondary)" }}>Expenses &amp; Refunds</span>
                <span className="num" style={{ fontWeight: 700, color: "var(--red-text)" }}>
                  −{formatNPR(dailyCash.expenseCashOut)}
                </span>
              </div>
              <div className="formula-row">
                <span style={{ color: "var(--text-secondary)" }}>Cash to Bank</span>
                <span className="num" style={{ fontWeight: 700, color: "var(--red-text)" }}>
                  −{formatNPR(dailyCash.cashToBankTransfer)}
                </span>
              </div>
              <div className="formula-row formula-total">
                <span>Expected Closing</span>
                <span className="num">{formatNPR(dailyCash.expectedClosingCash)}</span>
              </div>
              {dailyCash.actualClosingCash !== null && (
                <div className="formula-row" style={{ paddingTop: 8 }}>
                  <span style={{ color: "var(--text-secondary)", fontWeight: 600 }}>Actual Count</span>
                  <span className="num" style={{ fontWeight: 800, color: "var(--brand-primary)" }}>
                    {formatNPR(dailyCash.actualClosingCash)}
                  </span>
                </div>
              )}
            </div>

            <div className="dash-system-strip">
              <div className="dash-system-box">
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--brand-navy)" }}>
                    System Balance
                  </div>
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                    {selectedSystemBalance ? formatDisplayDate(selectedSystemBalance.date) : "Not recorded"}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span className="num" style={{ fontSize: 17, fontWeight: 800, color: "var(--brand-navy)" }}>
                    {selectedSystemBalance ? formatNPR(selectedSystemBalance.amount) : "—"}
                  </span>
                  <Link href="/balances" className="btn btn-secondary btn-xs">
                    Update
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge green">
                <Landmark size={17} />
              </div>
              <h2 className="card-title">Bank &amp; Wallets</h2>
            </div>
            <Link href="/balances" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
              Accounts <ArrowRight size={14} />
            </Link>
          </div>
          <div className="card-body stack-14">
            <div className="bank-balance-hero">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                  Closing Balance
                </span>
                <span style={{ fontSize: 11.5, color: "var(--text-muted)", fontWeight: 600 }}>
                  Opening{" "}
                  <strong className="num" style={{ color: "var(--brand-navy)" }}>
                    {formatNPR(bankSummary.openingBalance)}
                  </strong>
                </span>
              </div>
              <div
                className="num"
                style={{
                  fontSize: 28,
                  fontWeight: 800,
                  color: "var(--brand-navy)",
                  letterSpacing: "-0.025em",
                  marginTop: 2,
                }}
              >
                {formatNPR(bankSummary.closingBalance)}
              </div>
            </div>

            <div className="form-grid-2">
              <div className="bank-stat-row">
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <span className="badge badge-green" style={{ padding: 4 }}>
                    <ArrowDownLeft size={13} />
                  </span>
                  <span style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 600 }}>
                    Deposits
                  </span>
                </div>
                <span className="num" style={{ fontWeight: 700, color: "var(--green-text)" }}>
                  {formatNPR(todayStats.dayBankDeposits)}
                </span>
              </div>

              <div className="bank-stat-row">
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <span className="badge badge-red" style={{ padding: 4 }}>
                    <ArrowUpRight size={13} />
                  </span>
                  <span style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 600 }}>
                    Withdrawals
                  </span>
                </div>
                <span className="num" style={{ fontWeight: 700, color: "var(--red-text)" }}>
                  {formatNPR(todayStats.dayBankWithdrawals)}
                </span>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {bankAccountSummaries.map((item) => (
                <div key={item.account.id} className="bank-stat-row">
                  <div style={{ minWidth: 0 }}>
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
          </div>
        </section>
      </div>

      {/* Row 4: Live Data Tables (Tickets + Vouchers/Routes) */}
      <div className="dash-activity-grid">
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge">
                <TicketIcon size={17} />
              </div>
              <h2 className="card-title">Tickets</h2>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div className="dash-mini-tabs" role="tablist" aria-label="Ticket filter">
                <button
                  type="button"
                  role="tab"
                  aria-selected={ticketTab === "today"}
                  className={`dash-mini-tab ${ticketTab === "today" ? "active" : ""}`}
                  onClick={() => setTicketTab("today")}
                >
                  Today
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={ticketTab === "recent"}
                  className={`dash-mini-tab ${ticketTab === "recent" ? "active" : ""}`}
                  onClick={() => setTicketTab("recent")}
                >
                  Recent
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={ticketTab === "pending"}
                  className={`dash-mini-tab ${ticketTab === "pending" ? "active" : ""}`}
                  onClick={() => setTicketTab("pending")}
                >
                  Pending {pendingTicketsCount > 0 ? `(${pendingTicketsCount})` : ""}
                </button>
              </div>
              <Link href="/tickets" className="btn btn-ghost btn-xs" style={{ color: "var(--brand-primary)" }}>
                All <ArrowRight size={13} />
              </Link>
            </div>
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Passenger</th>
                  <th>Route</th>
                  <th className="num">Amount</th>
                  <th>Status</th>
                  <th>Method</th>
                </tr>
              </thead>
              <tbody>
                {displayedTickets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="empty-state" style={{ padding: "28px 16px" }}>
                      No tickets
                    </td>
                  </tr>
                ) : (
                  displayedTickets.map((t) => {
                    const due = Math.max(0, t.rate - t.paidAmount);
                    return (
                      <tr key={t.id}>
                        <td>
                          <Link
                            href={`/tickets?q=${encodeURIComponent(t.ticketNumber)}`}
                            className="mono"
                            style={{ fontWeight: 700, color: "var(--brand-primary)", fontSize: 12 }}
                          >
                            #{t.ticketNumber}
                          </Link>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {formatDisplayDate(t.dateOfBooking)}
                          </div>
                        </td>
                        <td style={{ fontWeight: 600 }}>{t.customerName}</td>
                        <td
                          className="mono"
                          style={{ whiteSpace: "nowrap", fontSize: 12.5, fontWeight: 600 }}
                          title={`${t.fromLocation} → ${t.toLocation}`}
                        >
                          {formatRoute(t.fromLocation, t.toLocation, " → ")}
                        </td>
                        <td className="num">
                          <div style={{ fontWeight: 700 }}>{formatNPR(t.rate, false)}</div>
                          {due > 0 && t.paymentStatus !== "Refund" && (
                            <div style={{ fontSize: 11, color: "var(--amber-text)", fontWeight: 600 }}>
                              Due {formatNPR(due, false)}
                            </div>
                          )}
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
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge navy">
                <BookOpen size={17} />
              </div>
              <h2 className="card-title">
                {rightTab === "vouchers" ? "Day Ledger" : "Day Routes"}
              </h2>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div className="dash-mini-tabs" role="tablist" aria-label="Activity view">
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === "vouchers"}
                  className={`dash-mini-tab ${rightTab === "vouchers" ? "active" : ""}`}
                  onClick={() => setRightTab("vouchers")}
                >
                  Ledger
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === "routes"}
                  className={`dash-mini-tab ${rightTab === "routes" ? "active" : ""}`}
                  onClick={() => setRightTab("routes")}
                >
                  Routes
                </button>
              </div>
              <Link
                href={rightTab === "vouchers" ? "/transactions" : "/reports"}
                className="btn btn-ghost btn-xs"
                style={{ color: "var(--brand-primary)" }}
              >
                All <ArrowRight size={13} />
              </Link>
            </div>
          </div>

          {rightTab === "vouchers" ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Updated</th>
                    <th>Particulars</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {recentVouchers.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="empty-state" style={{ padding: "28px 16px" }}>
                        No vouchers
                      </td>
                    </tr>
                  ) : (
                    recentVouchers.map((tx) => {
                      const isInflow = tx.type === "Cash In" || tx.type === "Bank Deposit";
                      const isTransfer = tx.type === "Cash to Bank Transfer";
                      return (
                        <tr key={tx.id}>
                          <td>
                            <div
                              className="mono"
                              style={{ fontWeight: 600, fontSize: 11.5, color: "var(--text-secondary)", whiteSpace: "nowrap" }}
                              title={formatDateTime(tx.updatedAt || tx.createdAt)}
                            >
                              {formatUpdatedTime(tx.updatedAt || tx.createdAt)}
                            </div>
                            {tx.referenceNo && (
                              <div className="mono" style={{ fontSize: 11, fontWeight: 700, color: "var(--brand-primary)" }}>
                                {tx.ticketId ? `#${tx.referenceNo}` : tx.referenceNo}
                              </div>
                            )}
                          </td>
                          <td>
                            <div
                              style={{
                                fontWeight: 600,
                                fontSize: 12.5,
                                maxWidth: 210,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                              title={tx.remarks}
                            >
                              {tx.remarks}
                            </div>
                            <div
                              style={{ fontSize: 11, color: "var(--text-muted)" }}
                              title={tx.bankAccountName || undefined}
                            >
                              {tx.type}
                              {tx.bankAccountName ? ` · ${formatBankInitials(tx.bankAccountName)}` : ""}
                            </div>
                          </td>
                          <td
                            className="num"
                            style={{
                              fontWeight: 800,
                              color: isTransfer
                                ? "var(--brand-primary)"
                                : isInflow
                                ? "var(--green-text)"
                                : "var(--red-text)",
                            }}
                          >
                            {isTransfer ? "" : isInflow ? "+" : "−"}
                            {formatNPR(tx.amount, false)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="card-body">
              {topRoutes.sorted.length === 0 ? (
                <div className="empty-state" style={{ padding: "24px 12px" }}>
                  No routes
                </div>
              ) : (
                <div className="dash-breakdown-list">
                  {topRoutes.sorted.map((item) => (
                    <div key={item.route} className="dash-breakdown-row" style={{ flexDirection: "column", alignItems: "stretch", gap: 4 }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <span style={{ fontWeight: 700, fontSize: 13, color: "var(--brand-navy)" }}>
                          {item.route}
                        </span>
                        <span className="num" style={{ fontWeight: 800, fontSize: 13 }}>
                          {formatNPR(item.sales)}
                        </span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11.5, color: "var(--text-muted)" }}>
                        <span>{item.count} tickets</span>
                        <span>Avg {formatNPR(item.sales / item.count)}</span>
                      </div>
                      <div className="dash-route-bar-track">
                        <div
                          className="dash-route-bar-fill"
                          style={{ width: `${Math.max(6, (item.sales / topRoutes.maxSales) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
