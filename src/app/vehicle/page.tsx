"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  BarChart3,
  Car,
  CreditCard,
  Plus,
  Receipt,
  RefreshCw,
  Route,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { useVehicleStore } from "@/context/VehicleContext";
import TripPaymentModal from "@/components/vehicle/TripPaymentModal";
import VehicleDateInput from "@/components/vehicle/VehicleDateInput";
import { formatNPR } from "@/lib/format";
import {
  formatDayShortLabel,
  formatMonthKeyLabel,
  getLastNDays,
  getLastNMonthKeys,
  getMonthKey,
} from "@/lib/vehicle/calendar";
import { TripItem } from "@/types/vehicle";

export default function VehicleDashboardPage() {
  const {
    state,
    todayIso,
    calendarMode,
    selectedMonth,
    setSelectedMonth,
    expiryAlerts,
    overdueTrips,
    formatDisplayDate,
    openQuickTripModal,
    openQuickExpenseModal,
    refreshData,
    pushToast,
  } = useVehicleStore();

  const [periodMode, setPeriodMode] = useState<"daily" | "monthly">("monthly");
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [payingTrip, setPayingTrip] = useState<TripItem | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshData();
    setIsRefreshing(false);
    pushToast({ type: "success", title: "Synced" });
  };

  const monthOptions = useMemo(() => {
    const set = new Set<string>(getLastNMonthKeys(todayIso, calendarMode, 12));
    for (const t of state.trips) {
      const k = getMonthKey(t.fromDate, calendarMode);
      if (k) set.add(k);
    }
    for (const e of state.expenses) {
      const k = getMonthKey(e.date, calendarMode);
      if (k) set.add(k);
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [todayIso, calendarMode, state.trips, state.expenses]);

  const activeMonth = useMemo(() => {
    if (selectedMonth === "all") return "all";
    if (monthOptions.includes(selectedMonth)) return selectedMonth;
    return getMonthKey(todayIso, calendarMode);
  }, [selectedMonth, monthOptions, todayIso, calendarMode]);

  const snapshot = useMemo(() => {
    const inPeriod = (dateStr: string) =>
      periodMode === "daily"
        ? dateStr === selectedDate
        : activeMonth === "all" || getMonthKey(dateStr, calendarMode) === activeMonth;

    const trips = state.trips.filter((t) => inPeriod(t.fromDate));
    const expenses = state.expenses.filter((e) => inPeriod(e.date));

    const totalRevenue = trips.reduce((s, t) => s + t.fare, 0);
    const collected = trips.reduce((s, t) => s + t.paidAmount, 0);
    const pending = trips.reduce((s, t) => s + t.balanceDue, 0);
    const pendingCount = trips.filter((t) => t.balanceDue > 0).length;
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = totalRevenue - totalExpenses;
    const collectionPct =
      totalRevenue > 0 ? Math.min(100, Math.round((collected / totalRevenue) * 100)) : 0;

    const byCategory = {
      "Oil/Fuel": 0,
      Maintenance: 0,
      Salary: 0,
      Advance: 0,
      Other: 0,
    };
    for (const e of expenses) {
      byCategory[e.category] += e.amount;
    }

    return {
      tripsCount: trips.length,
      expensesCount: expenses.length,
      totalRevenue,
      collected,
      collectionPct,
      pending,
      pendingCount,
      totalExpenses,
      netProfit,
      byCategory,
    };
  }, [state.trips, state.expenses, periodMode, selectedDate, activeMonth, calendarMode]);

  const trendData = useMemo(() => {
    if (periodMode === "daily") {
      const days = getLastNDays(selectedDate, 7);
      return days.map((iso) => {
        const rev = state.trips
          .filter((t) => t.fromDate === iso)
          .reduce((s, t) => s + t.fare, 0);
        const exp = state.expenses
          .filter((e) => e.date === iso)
          .reduce((s, e) => s + e.amount, 0);
        return { ym: iso, label: formatDayShortLabel(iso, calendarMode), rev, exp };
      });
    }
    const months = getLastNMonthKeys(todayIso, calendarMode, 6);
    return months.map((ym) => {
      const rev = state.trips
        .filter((t) => getMonthKey(t.fromDate, calendarMode) === ym)
        .reduce((s, t) => s + t.fare, 0);
      const exp = state.expenses
        .filter((e) => getMonthKey(e.date, calendarMode) === ym)
        .reduce((s, e) => s + e.amount, 0);
      return { ym, label: formatMonthKeyLabel(ym, calendarMode, true), rev, exp };
    });
  }, [periodMode, selectedDate, todayIso, calendarMode, state.trips, state.expenses]);

  const maxTrendVal = useMemo(
    () => Math.max(1000, ...trendData.flatMap((d) => [d.rev, d.exp])),
    [trendData]
  );

  const recentTrips = useMemo(
    () =>
      periodMode === "daily"
        ? state.trips.filter((t) => t.fromDate === selectedDate)
        : state.trips.slice(0, 7),
    [state.trips, periodMode, selectedDate]
  );
  const dailyExpenses = useMemo(
    () =>
      periodMode === "daily"
        ? state.expenses.filter((e) => e.date === selectedDate)
        : [],
    [state.expenses, periodMode, selectedDate]
  );
  const hasAlerts = overdueTrips.length > 0 || expiryAlerts.length > 0;
  const needsSetup = state.vehicles.length === 0;

  return (
    <div className="stack-20">
      {/* Clean Header — Exact Ticket Dashboard Simplicity */}
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">
            {periodMode === "daily"
              ? `${formatDisplayDate(selectedDate)}${selectedDate === todayIso ? " · Today" : ""}`
              : formatMonthKeyLabel(activeMonth, calendarMode)}
          </p>
        </div>
        <div className="page-actions">
          <div className="dash-mini-tabs" role="tablist" aria-label="Report period">
            <button
              type="button"
              role="tab"
              aria-selected={periodMode === "daily"}
              className={`dash-mini-tab ${periodMode === "daily" ? "active" : ""}`}
              onClick={() => setPeriodMode("daily")}
            >
              Daily
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={periodMode === "monthly"}
              className={`dash-mini-tab ${periodMode === "monthly" ? "active" : ""}`}
              onClick={() => setPeriodMode("monthly")}
            >
              Monthly
            </button>
          </div>
          {periodMode === "daily" ? (
            <VehicleDateInput
              compact
              ariaLabel="Select report date"
              value={selectedDate}
              onChange={(d) => {
                if (d) setSelectedDate(d);
              }}
              style={{ minHeight: 34 }}
            />
          ) : (
            <select
              className="select"
              style={{ width: "auto", minWidth: 130, minHeight: 35, padding: "5px 10px", fontSize: 13, fontWeight: 600 }}
              aria-label="Month"
              value={activeMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
            >
              <option value="all">All Time</option>
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {formatMonthKeyLabel(m, calendarMode)}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw size={14} /> {isRefreshing ? "Syncing..." : "Refresh"}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => openQuickExpenseModal()}
          >
            <Plus size={14} /> Expense
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openQuickTripModal()}
          >
            <Plus size={14} /> New Trip
          </button>
        </div>
      </div>

      {/* Setup bar only if no vehicles exist */}
      {needsSetup && (
        <section className="setup-checklist-card" style={{ marginBottom: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--brand-navy)" }}>
            Add your fleet to get started
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Link href="/vehicle/vehicles" className="btn btn-primary btn-xs">
              <Car size={13} /> Add Vehicle
            </Link>
            <Link href="/vehicle/drivers" className="btn btn-secondary btn-xs">
              <Users size={13} /> Add Driver
            </Link>
          </div>
        </section>
      )}

      {/* 4 Clean Executive KPI Cards (Exact Ticket 4-Column Grid) */}
      <section className="kpi-grid" style={{ marginBottom: 0 }}>
        <Link href="/vehicle/trips" className="kpi-card">
          <div className="kpi-icon blue">
            <Banknote size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Revenue</div>
            <div className="kpi-value">{formatNPR(snapshot.totalRevenue)}</div>
            <div className="kpi-meta">
              <span>{snapshot.tripsCount} trips</span>
              <span>·</span>
              <span style={{ color: "var(--green-text)", fontWeight: 600 }}>
                {snapshot.collectionPct}% paid
              </span>
            </div>
          </div>
        </Link>

        <Link href="/vehicle/trips?status=pending" className="kpi-card">
          <div className={`kpi-icon ${snapshot.pending > 0 ? "amber" : "green"}`}>
            <AlertCircle size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Pending Dues</div>
            <div className="kpi-value">{formatNPR(snapshot.pending)}</div>
            <div className="kpi-meta">
              <span>{snapshot.pendingCount > 0 ? `${snapshot.pendingCount} unpaid` : "All settled"}</span>
            </div>
          </div>
        </Link>

        <Link href="/vehicle/expenses" className="kpi-card">
          <div className="kpi-icon red">
            <Receipt size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Expenses</div>
            <div className="kpi-value">{formatNPR(snapshot.totalExpenses)}</div>
            <div className="kpi-meta">
              <span>{snapshot.expensesCount} entries</span>
            </div>
          </div>
        </Link>

        <Link href="/vehicle/reports" className="kpi-card">
          <div className={`kpi-icon ${snapshot.netProfit >= 0 ? "green" : "red"}`}>
            {snapshot.netProfit >= 0 ? <TrendingUp size={22} /> : <TrendingDown size={22} />}
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Net P&amp;L</div>
            <div
              className="kpi-value"
              style={{ color: snapshot.netProfit >= 0 ? "var(--green-text)" : "var(--red-text)" }}
            >
              {formatNPR(snapshot.netProfit)}
            </div>
            <div className="kpi-meta">
              <span>Bank in {formatNPR(snapshot.collected)}</span>
            </div>
          </div>
        </Link>
      </section>

      {/* Alerts only appear when something actually needs attention */}
      {hasAlerts && (
        <section className="card">
          <div className="card-header" style={{ padding: "12px 20px" }}>
            <h2 className="card-title" style={{ fontSize: 14.5 }}>
              Alerts ({overdueTrips.length + expiryAlerts.length})
            </h2>
          </div>
          <div className="card-body" style={{ padding: "12px 20px" }}>
            <div className="two-col-grid" style={{ gap: 10 }}>
              {overdueTrips.slice(0, 4).map((t) => (
                <div key={t.id} className="vms-alert-row expired">
                  <div style={{ fontSize: 12.5 }}>
                    <strong>{t.tripCode}</strong> · {t.payeeName} ·{" "}
                    <span className="mono" style={{ color: "var(--red-text)", fontWeight: 700 }}>
                      {formatNPR(t.balanceDue)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-xs"
                    onClick={() => setPayingTrip(t)}
                  >
                    Pay
                  </button>
                </div>
              ))}
              {expiryAlerts.slice(0, 4).map((a) => (
                <Link key={a.id} href="/vehicle/drivers" className={`vms-alert-row ${a.severity}`}>
                  <div style={{ fontSize: 12.5 }}>
                    <strong>{a.entityLabel}</strong> · {a.documentType}
                  </div>
                  <span className={`badge ${a.severity === "expired" ? "badge-red" : "badge-pending"}`}>
                    {a.daysRemaining < 0 ? "Expired" : `${a.daysRemaining}d`}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Analytics Row */}
      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge">
                <BarChart3 size={17} />
              </div>
              <h2 className="card-title">
                Revenue vs. Expenses ({periodMode === "daily" ? "7 Days" : "6 Months"})
              </h2>
            </div>
            <div style={{ display: "flex", gap: 12, fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 3, background: "#1a63e0" }} />
                Revenue
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 3, background: "#dc2626" }} />
                Expenses
              </span>
            </div>
          </div>
          <div className="card-body">
            <svg viewBox="0 0 560 185" style={{ width: "100%", height: "auto" }}>
              {[0, 0.5, 1].map((frac) => {
                const y = 150 - frac * 125;
                return (
                  <line
                    key={frac}
                    x1="28"
                    x2="548"
                    y1={y}
                    y2={y}
                    stroke="var(--border-light)"
                    strokeDasharray={frac === 0 ? undefined : "3 3"}
                  />
                );
              })}
              {trendData.map((d, idx) => {
                const slotW = 516 / Math.max(1, trendData.length);
                const groupX = 28 + idx * slotW + (slotW - 44) / 2;
                const revH = Math.max(3, (d.rev / maxTrendVal) * 125);
                const expH = Math.max(3, (d.exp / maxTrendVal) * 125);
                return (
                  <g key={d.ym}>
                    <rect x={groupX} y={150 - revH} width="20" height={revH} rx="4" fill="#1a63e0">
                      <title>{`${d.label} Revenue: ${formatNPR(d.rev)}`}</title>
                    </rect>
                    <rect x={groupX + 24} y={150 - expH} width="20" height={expH} rx="4" fill="#dc2626">
                      <title>{`${d.label} Expenses: ${formatNPR(d.exp)}`}</title>
                    </rect>
                    <text
                      x={groupX + 22}
                      y="172"
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="var(--text-secondary)"
                    >
                      {d.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge amber">
                <Receipt size={17} />
              </div>
              <h2 className="card-title">Expense Mix</h2>
            </div>
            <Link href="/vehicle/expenses" className="btn btn-ghost btn-xs" style={{ color: "var(--brand-primary)" }}>
              All <ArrowRight size={13} />
            </Link>
          </div>
          <div className="card-body stack-14">
            {(
              [
                { key: "Oil/Fuel", color: "#d97706" },
                { key: "Maintenance", color: "#dc2626" },
                { key: "Salary", color: "#1a63e0" },
                { key: "Advance", color: "#0e7c8a" },
                { key: "Other", color: "#64748b" },
              ] as const
            ).map((item) => {
              const val = snapshot.byCategory[item.key];
              const pct =
                snapshot.totalExpenses > 0
                  ? Math.round((val / snapshot.totalExpenses) * 100)
                  : 0;
              return (
                <div key={item.key}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 5 }}>
                    <span style={{ fontWeight: 600 }}>{item.key}</span>
                    <span className="mono" style={{ fontWeight: 700 }}>{formatNPR(val)}</span>
                  </div>
                  <div className="vms-bar-track">
                    <div className="vms-bar-fill" style={{ width: `${pct}%`, background: item.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Recent Trips */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon-badge navy">
              <Route size={17} />
            </div>
            <h2 className="card-title">
              {periodMode === "daily"
                ? `Trips (${recentTrips.length})`
                : "Recent Trips"}
            </h2>
          </div>
          <Link href="/vehicle/trips" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
            View All <ArrowRight size={14} />
          </Link>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Trip #</th>
                <th>Dates</th>
                <th>Vehicle</th>
                <th>Payee</th>
                <th className="num">Fare</th>
                <th className="num">Due</th>
                <th>Status</th>
                <th className="num">Pay</th>
              </tr>
            </thead>
            <tbody>
              {recentTrips.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: 28, color: "var(--text-muted)" }}>
                    No trips yet.
                  </td>
                </tr>
              ) : (
                recentTrips.map((t) => (
                  <tr key={t.id}>
                    <td className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)" }}>
                      {t.tripCode}
                    </td>
                    <td style={{ whiteSpace: "nowrap", fontSize: 12.5 }}>
                      {formatDisplayDate(t.fromDate)} · {t.days}d
                    </td>
                    <td>
                      <Link
                        href={`/vehicle/vehicles/${t.vehicleId}`}
                        className="mono"
                        style={{ fontWeight: 700, color: "var(--brand-navy)" }}
                      >
                        {t.vehiclePlate}
                      </Link>
                    </td>
                    <td style={{ fontWeight: 600 }}>{t.payeeName}</td>
                    <td className="num mono" style={{ fontWeight: 700 }}>{formatNPR(t.fare)}</td>
                    <td
                      className="num mono"
                      style={{
                        fontWeight: 700,
                        color: t.balanceDue > 0 ? "var(--red-text)" : "var(--text-muted)",
                      }}
                    >
                      {formatNPR(t.balanceDue)}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          t.paymentStatus === "Paid"
                            ? "badge-paid"
                            : t.paymentStatus === "Partial"
                            ? "badge-partial"
                            : "badge-red"
                        }`}
                      >
                        {t.paymentStatus}
                      </span>
                    </td>
                    <td className="num">
                      <button
                        type="button"
                        className="action-icon-btn pay"
                        onClick={() => setPayingTrip(t)}
                        title="Bank Payment"
                      >
                        <CreditCard size={15} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {periodMode === "daily" && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge amber">
                <Receipt size={17} />
              </div>
              <h2 className="card-title">Expenses ({dailyExpenses.length})</h2>
            </div>
            <Link href="/vehicle/expenses" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
              View All <ArrowRight size={14} />
            </Link>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Voucher #</th>
                  <th>Category</th>
                  <th>Vehicle / Driver</th>
                  <th>Bank</th>
                  <th>Remarks</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {dailyExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>
                      No expenses recorded on {formatDisplayDate(selectedDate)}.
                    </td>
                  </tr>
                ) : (
                  dailyExpenses.map((e) => (
                    <tr key={e.id}>
                      <td className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)" }}>
                        {e.voucherNo}
                        {e.tripCode ? ` · ${e.tripCode}` : ""}
                      </td>
                      <td>
                        <span className="badge badge-neutral">{e.category}</span>
                      </td>
                      <td>{e.vehiclePlate || e.driverName || "General"}</td>
                      <td>{e.accountName || "Bank"}</td>
                      <td style={{ fontSize: 12.5 }}>{e.remarks || "—"}</td>
                      <td className="num mono" style={{ fontWeight: 700, color: "var(--red-text)" }}>
                        {formatNPR(e.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <TripPaymentModal trip={payingTrip} onClose={() => setPayingTrip(null)} />
    </div>
  );
}
