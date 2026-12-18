"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Banknote,
  BarChart3,
  CreditCard,
  Download,
  FileSpreadsheet,
  History,
  Landmark,
  Plus,
  Printer,
  Receipt,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  X,
} from "lucide-react";
import { useVehicleStore } from "@/context/VehicleContext";
import VehicleDateInput from "@/components/vehicle/VehicleDateInput";
import TripPaymentModal from "@/components/vehicle/TripPaymentModal";
import { VehiclePrintFooter, VehiclePrintHeader } from "@/components/vehicle/VehiclePrintHeader";
import { buildVehiclePnLMatrix } from "@/lib/vehicle/calculations";
import { DatePreset, getPresetDateRange } from "@/lib/vehicle/calendar";
import { exportToCSV, formatDateTime, formatNPR } from "@/lib/format";
import { TripItem } from "@/types/vehicle";

type ReportTab = "pnl" | "by-vehicle" | "receivables" | "accounts" | "backup";

export default function VehicleReportsPage() {
  const {
    state,
    todayIso,
    calendarMode,
    isSaving,
    formatDisplayDate,
    addAccount,
    deleteAccount,
    exportBackupJSON,
    importBackupJSON,
    confirmAction,
  } = useVehicleStore();

  const [tab, setTab] = useState<ReportTab>("pnl");
  const [activePreset, setActivePreset] = useState<DatePreset | null>("month");
  const [lastCalMode, setLastCalMode] = useState(calendarMode);
  const [dateFrom, setDateFrom] = useState(
    () => getPresetDateRange("month", todayIso, calendarMode).from
  );
  const [dateTo, setDateTo] = useState(
    () => getPresetDateRange("month", todayIso, calendarMode).to
  );
  const [vehicleId, setVehicleId] = useState("");
  const [driverId, setDriverId] = useState("");
  const [payeeFilter, setPayeeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const [payingTrip, setPayingTrip] = useState<TripItem | null>(null);
  const [accModalOpen, setAccModalOpen] = useState(false);
  const [accName, setAccName] = useState("");
  const [accNumber, setAccNumber] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  if (lastCalMode !== calendarMode) {
    setLastCalMode(calendarMode);
    if (activePreset && activePreset !== "all") {
      const range = getPresetDateRange(activePreset, todayIso, calendarMode);
      setDateFrom(range.from);
      setDateTo(range.to);
    }
  }

  const applyPreset = (preset: DatePreset) => {
    setActivePreset(preset);
    const range = getPresetDateRange(preset, todayIso, calendarMode);
    setDateFrom(range.from);
    setDateTo(range.to);
  };

  const filteredTrips = useMemo(() => {
    const pq = payeeFilter.trim().toLowerCase();
    return state.trips.filter((t) => {
      if (dateFrom && t.fromDate < dateFrom) return false;
      if (dateTo && t.fromDate > dateTo) return false;
      if (vehicleId && t.vehicleId !== vehicleId) return false;
      if (driverId && t.driverId !== driverId) return false;
      if (pq && !t.payeeName.toLowerCase().includes(pq)) return false;
      if (statusFilter !== "all") {
        if (statusFilter === "pending" && t.balanceDue <= 0) return false;
        if (statusFilter !== "pending" && t.paymentStatus !== statusFilter) return false;
      }
      if (
        accountFilter !== "all" &&
        !t.payments.some((p) => p.accountId === accountFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [state.trips, dateFrom, dateTo, vehicleId, driverId, payeeFilter, statusFilter, accountFilter]);

  const filteredExpenses = useMemo(() => {
    return state.expenses.filter((e) => {
      if (dateFrom && e.date < dateFrom) return false;
      if (dateTo && e.date > dateTo) return false;
      if (vehicleId && e.vehicleId !== vehicleId) return false;
      if (driverId && e.driverId !== driverId) return false;
      if (categoryFilter !== "all" && e.category !== categoryFilter) return false;
      if (accountFilter !== "all" && e.accountId !== accountFilter) return false;
      return true;
    });
  }, [state.expenses, dateFrom, dateTo, vehicleId, driverId, categoryFilter, accountFilter]);

  const overall = useMemo(() => {
    const revenue = filteredTrips.reduce((s, t) => s + t.fare, 0);
    const collected = filteredTrips.reduce((s, t) => s + t.paidAmount, 0);
    const pending = filteredTrips.reduce((s, t) => s + t.balanceDue, 0);
    const oilFuel = filteredExpenses
      .filter((e) => e.category === "Oil/Fuel")
      .reduce((s, e) => s + e.amount, 0);
    const maintenance = filteredExpenses
      .filter((e) => e.category === "Maintenance")
      .reduce((s, e) => s + e.amount, 0);
    const salary = filteredExpenses
      .filter((e) => e.category === "Salary")
      .reduce((s, e) => s + e.amount, 0);
    const advance = filteredExpenses
      .filter((e) => e.category === "Advance")
      .reduce((s, e) => s + e.amount, 0);
    const other = filteredExpenses
      .filter((e) => e.category === "Other")
      .reduce((s, e) => s + e.amount, 0);
    const totalExpenses = oilFuel + maintenance + salary + advance + other;
    const marginPct =
      revenue > 0 ? Math.round(((revenue - totalExpenses) / revenue) * 1000) / 10 : null;
    return {
      revenue,
      collected,
      pending,
      oilFuel,
      maintenance,
      salary,
      advance,
      other,
      totalExpenses,
      netProfit: revenue - totalExpenses,
      cashFlowNet: collected - totalExpenses,
      marginPct,
    };
  }, [filteredTrips, filteredExpenses]);

  const vehicleMatrix = useMemo(() => {
    const vehiclesScope = vehicleId
      ? state.vehicles.filter((v) => v.id === vehicleId)
      : state.vehicles;
    return buildVehiclePnLMatrix(vehiclesScope, filteredTrips, filteredExpenses);
  }, [state.vehicles, vehicleId, filteredTrips, filteredExpenses]);

  const vehicleMatrixTotals = useMemo(
    () =>
      vehicleMatrix.reduce(
        (acc, r) => ({
          trips: acc.trips + r.tripCount,
          days: acc.days + r.totalDays,
          revenue: acc.revenue + r.revenue,
          collected: acc.collected + r.collected,
          pending: acc.pending + r.pending,
          oilFuel: acc.oilFuel + r.oilFuel,
          maintenance: acc.maintenance + r.maintenance,
          salAdv: acc.salAdv + r.salary + r.advance,
          other: acc.other + r.other,
          totalExpenses: acc.totalExpenses + r.totalExpenses,
          netProfit: acc.netProfit + r.netProfit,
        }),
        {
          trips: 0,
          days: 0,
          revenue: 0,
          collected: 0,
          pending: 0,
          oilFuel: 0,
          maintenance: 0,
          salAdv: 0,
          other: 0,
          totalExpenses: 0,
          netProfit: 0,
        }
      ),
    [vehicleMatrix]
  );

  const pendingReceivables = useMemo(
    () =>
      filteredTrips
        .filter((t) => t.balanceDue > 0)
        .sort((a, b) => b.balanceDue - a.balanceDue),
    [filteredTrips]
  );

  const duesTotals = useMemo(
    () =>
      pendingReceivables.reduce(
        (acc, t) => ({
          fare: acc.fare + t.fare,
          paid: acc.paid + t.paidAmount,
          due: acc.due + t.balanceDue,
        }),
        { fare: 0, paid: 0, due: 0 }
      ),
    [pendingReceivables]
  );

  const accountSummary = useMemo(() => {
    const scope =
      accountFilter !== "all"
        ? state.accounts.filter((a) => a.id === accountFilter)
        : state.accounts;
    return scope.map((acc) => {
      let inflow = 0;
      for (const t of filteredTrips) {
        for (const p of t.payments) {
          if (p.accountId === acc.id) inflow += p.amount;
        }
      }
      const outflow = filteredExpenses
        .filter((e) => e.accountId === acc.id)
        .reduce((s, e) => s + e.amount, 0);
      return {
        account: acc,
        inflow,
        outflow,
      };
    });
  }, [state.accounts, accountFilter, filteredTrips, filteredExpenses]);

  const accountTotals = useMemo(
    () =>
      accountSummary.reduce(
        (acc, r) => ({ inflow: acc.inflow + r.inflow, outflow: acc.outflow + r.outflow }),
        { inflow: 0, outflow: 0 }
      ),
    [accountSummary]
  );

  const excelHref = useMemo(() => {
    const p = new URLSearchParams();
    if (dateFrom) p.set("from", dateFrom);
    if (dateTo) p.set("to", dateTo);
    if (vehicleId) p.set("vehicleId", vehicleId);
    if (driverId) p.set("driverId", driverId);
    if (payeeFilter.trim()) p.set("payee", payeeFilter.trim());
    if (statusFilter !== "all") p.set("status", statusFilter);
    if (accountFilter !== "all") p.set("accountId", accountFilter);
    if (categoryFilter !== "all") p.set("category", categoryFilter);
    return `/api/vehicle/export?${p.toString()}`;
  }, [dateFrom, dateTo, vehicleId, driverId, payeeFilter, statusFilter, accountFilter, categoryFilter]);

  const handleExportActiveCSV = () => {
    if (tab === "pnl") {
      exportToCSV(
        `VMS_PnL_${todayIso}.csv`,
        ["Item", "Amount (NPR)"],
        [
          ["Trip Revenue", overall.revenue],
          ["Collected (Bank)", overall.collected],
          ["Pending Dues", overall.pending],
          ["Oil / Fuel", overall.oilFuel],
          ["Maintenance", overall.maintenance],
          ["Salary", overall.salary],
          ["Advance", overall.advance],
          ["Other", overall.other],
          ["Total Expenses", overall.totalExpenses],
          ["Net Profit / Loss", overall.netProfit],
          ["Profit Margin (%)", overall.marginPct !== null ? `${overall.marginPct}%` : "—"],
        ]
      );
      return;
    }
    if (tab === "receivables") {
      exportToCSV(
        `VMS_Pending_Dues_${todayIso}.csv`,
        ["Trip #", "From", "To", "Vehicle", "Payee", "Contact", "Fare", "Paid", "Balance Due", "Status"],
        [
          ...pendingReceivables.map((t) => [
            t.tripCode,
            t.fromDate,
            t.toDate,
            t.vehiclePlate,
            t.payeeName,
            t.contactNumber,
            t.fare,
            t.paidAmount,
            t.balanceDue,
            t.paymentStatus,
          ]),
          ["TOTAL", "", "", "", "", "", duesTotals.fare, duesTotals.paid, duesTotals.due, ""],
        ]
      );
      return;
    }
    if (tab === "accounts") {
      exportToCSV(
        `VMS_Banks_${todayIso}.csv`,
        ["Bank Name", "Account Number", "Received (Trips)", "Paid (Expenses)"],
        [
          ...accountSummary.map((r) => [
            r.account.name,
            r.account.accountNumber || "",
            r.inflow,
            r.outflow,
          ]),
          ["TOTAL", "", accountTotals.inflow, accountTotals.outflow],
        ]
      );
      return;
    }
    exportToCSV(
      `VMS_By_Vehicle_PnL_${todayIso}.csv`,
      [
        "Vehicle",
        "Model",
        "Trips",
        "Days",
        "Revenue",
        "Collected",
        "Pending",
        "Oil/Fuel",
        "Maintenance",
        "Salary",
        "Advance",
        "Other",
        "Total Expenses",
        "Net Profit/Loss",
      ],
      [
        ...vehicleMatrix.map((r) => [
          r.plateNumber,
          r.modelType,
          r.tripCount,
          r.totalDays,
          r.revenue,
          r.collected,
          r.pending,
          r.oilFuel,
          r.maintenance,
          r.salary,
          r.advance,
          r.other,
          r.totalExpenses,
          r.netProfit,
        ]),
        [
          "TOTAL",
          "",
          vehicleMatrixTotals.trips,
          vehicleMatrixTotals.days,
          vehicleMatrixTotals.revenue,
          vehicleMatrixTotals.collected,
          vehicleMatrixTotals.pending,
          vehicleMatrixTotals.oilFuel,
          vehicleMatrixTotals.maintenance,
          vehicleMatrix.reduce((s, r) => s + r.salary, 0),
          vehicleMatrix.reduce((s, r) => s + r.advance, 0),
          vehicleMatrixTotals.other,
          vehicleMatrixTotals.totalExpenses,
          vehicleMatrixTotals.netProfit,
        ],
      ]
    );
  };

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    const ok = await addAccount({
      name: accName.trim(),
      methodType: "Bank",
      accountNumber: accNumber.trim(),
      openingBalance: 0,
      isDefault: false,
    });
    if (ok) {
      setAccModalOpen(false);
      setAccName("");
      setAccNumber("");
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ok = await confirmAction({
      title: "Restore VMS JSON Backup?",
      message:
        "This will replace all vehicles, drivers, trips, and expenses in the VMS tables (vms_*). Ticket System tables are never touched. Continue?",
      confirmLabel: "Restore VMS Backup",
      danger: true,
    });
    if (ok) {
      await importBackupJSON(text);
    }
    e.target.value = "";
  };

  const printTitle =
    tab === "by-vehicle"
      ? "By-Vehicle Profit & Loss Report"
      : tab === "receivables"
      ? "Pending Receivables Statement"
      : tab === "accounts"
      ? "Bank Accounts Summary"
      : "Fleet Profit & Loss Statement";

  const printFilterParts: string[] = [];
  if (dateFrom || dateTo) {
    printFilterParts.push(
      `Period: ${dateFrom ? formatDisplayDate(dateFrom) : "Start"} to ${
        dateTo ? formatDisplayDate(dateTo) : "Present"
      }`
    );
  } else {
    printFilterParts.push("Period: All Time");
  }
  if (vehicleId) {
    const v = state.vehicles.find((x) => x.id === vehicleId);
    if (v) printFilterParts.push(`Vehicle: ${v.plateNumber}`);
  }
  if (driverId) {
    const d = state.drivers.find((x) => x.id === driverId);
    if (d) printFilterParts.push(`Driver: ${d.fullName}`);
  }
  if (payeeFilter.trim()) printFilterParts.push(`Payee: ${payeeFilter.trim()}`);
  if (statusFilter !== "all") printFilterParts.push(`Status: ${statusFilter}`);
  if (accountFilter !== "all") {
    const a = state.accounts.find((x) => x.id === accountFilter);
    if (a) printFilterParts.push(`Bank: ${a.name}`);
  }
  if (categoryFilter !== "all") printFilterParts.push(`Category: ${categoryFilter}`);

  return (
    <div className="stack-20">
      <VehiclePrintHeader
        title={printTitle}
        subtitle={printFilterParts.join(" · ")}
        metaRight={
          tab === "receivables"
            ? [
                { label: "Unpaid Trips", value: String(pendingReceivables.length) },
                { label: "Total Due", value: formatNPR(duesTotals.due) },
              ]
            : tab === "accounts"
            ? [
                { label: "Received", value: formatNPR(accountTotals.inflow) },
                { label: "Paid", value: formatNPR(accountTotals.outflow) },
              ]
            : [
                { label: "Total Revenue", value: formatNPR(overall.revenue) },
                { label: "Total Expenses", value: formatNPR(overall.totalExpenses) },
                { label: "Net P&L", value: formatNPR(overall.netProfit) },
              ]
        }
      />

      <div className="page-header no-print" style={{ marginBottom: 0 }}>
        <h1 className="page-title">Reports</h1>
        <div className="page-actions">
          <a href={excelHref} className="btn btn-primary btn-sm">
            <FileSpreadsheet size={14} /> Excel
          </a>
          {tab !== "backup" && (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportActiveCSV}>
                <Download size={14} /> CSV
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
                <Printer size={14} /> PDF
              </button>
            </>
          )}
        </div>
      </div>

      {/* Clean Filter Card */}
      <div className="card no-print">
        <div className="vms-filter-head">
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(
              [
                { key: "today", label: "Today" },
                { key: "month", label: "This Month" },
                { key: "lastMonth", label: "Last Month" },
                { key: "year", label: "This Year" },
                { key: "all", label: "All Time" },
              ] as const
            ).map((p) => (
              <button
                key={p.key}
                type="button"
                className={`btn btn-xs ${activePreset === p.key ? "btn-primary" : "btn-secondary"}`}
                onClick={() => applyPreset(p.key)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => setShowMoreFilters((v) => !v)}
            >
              {showMoreFilters ? "Less Filters" : "More Filters"}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => {
                applyPreset("all");
                setVehicleId("");
                setDriverId("");
                setPayeeFilter("");
                setStatusFilter("all");
                setAccountFilter("all");
                setCategoryFilter("all");
              }}
            >
              Reset
            </button>
          </div>
        </div>
        <div className="vms-filter-wrap stack-14" style={{ borderBottom: "none" }}>
          <div className="filter-bar">
            <VehicleDateInput
              style={{ width: "auto", minWidth: 140 }}
              placeholder="From"
              value={dateFrom}
              allowClear
              onChange={(d) => {
                setActivePreset(null);
                setDateFrom(d);
              }}
            />
            <VehicleDateInput
              style={{ width: "auto", minWidth: 140 }}
              placeholder="To"
              value={dateTo}
              allowClear
              onChange={(d) => {
                setActivePreset(null);
                setDateTo(d);
              }}
            />
            <select
              className="select"
              style={{ width: "auto", minWidth: 145 }}
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
            >
              <option value="">All Vehicles</option>
              {state.vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plateNumber}
                </option>
              ))}
            </select>
            <select
              className="select"
              style={{ width: "auto", minWidth: 135 }}
              value={driverId}
              onChange={(e) => setDriverId(e.target.value)}
            >
              <option value="">All Drivers</option>
              {state.drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName}
                </option>
              ))}
            </select>
          </div>

          {showMoreFilters && (
            <div className="filter-bar">
              <input
                className="input"
                style={{ width: "auto", minWidth: 150, flex: "1 1 150px" }}
                value={payeeFilter}
                onChange={(e) => setPayeeFilter(e.target.value)}
                placeholder="Payee..."
              />
              <select
                className="select"
                style={{ width: "auto", minWidth: 130 }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="Unpaid">Unpaid</option>
                <option value="Partial">Partial</option>
                <option value="Paid">Paid</option>
              </select>
              <select
                className="select"
                style={{ width: "auto", minWidth: 145 }}
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
              >
                <option value="all">All Banks</option>
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <select
                className="select"
                style={{ width: "auto", minWidth: 135 }}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="all">All Categories</option>
                <option value="Oil/Fuel">Oil/Fuel</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Salary">Salary</option>
                <option value="Advance">Advance</option>
                <option value="Other">Other</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="no-print">
        <div className="tabs-bar" role="tablist">
          <button type="button" className={`tab-btn ${tab === "pnl" ? "active" : ""}`} onClick={() => setTab("pnl")}>
            <BarChart3 size={15} /> P&amp;L
          </button>
          <button type="button" className={`tab-btn ${tab === "by-vehicle" ? "active" : ""}`} onClick={() => setTab("by-vehicle")}>
            <span>By Vehicle</span>
            <span className="tab-count">{vehicleMatrix.length}</span>
          </button>
          <button type="button" className={`tab-btn ${tab === "receivables" ? "active" : ""}`} onClick={() => setTab("receivables")}>
            <span>Dues</span>
            <span className="tab-count">{pendingReceivables.length}</span>
          </button>
          <button type="button" className={`tab-btn ${tab === "accounts" ? "active" : ""}`} onClick={() => setTab("accounts")}>
            <Landmark size={15} /> Banks
          </button>
          <button type="button" className={`tab-btn ${tab === "backup" ? "active" : ""}`} onClick={() => setTab("backup")}>
            <ShieldCheck size={15} /> Backup
          </button>
        </div>
      </div>

      {/* TAB 1: OVERALL P&L */}
      {tab === "pnl" && (
        <div className="stack-20">
          <section className="kpi-grid" style={{ marginBottom: 0 }}>
            <div className="kpi-card">
              <div className="kpi-icon blue">
                <Banknote size={21} />
              </div>
              <div className="kpi-body">
                <div className="kpi-label">Revenue</div>
                <div className="kpi-value">{formatNPR(overall.revenue)}</div>
                <div className="kpi-meta">{filteredTrips.length} trips</div>
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-icon amber">
                <AlertCircle size={21} />
              </div>
              <div className="kpi-body">
                <div className="kpi-label">Pending Dues</div>
                <div className="kpi-value" style={{ color: "var(--amber-text)" }}>
                  {formatNPR(overall.pending)}
                </div>
                <div className="kpi-meta">{pendingReceivables.length} unpaid</div>
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-icon red">
                <Receipt size={21} />
              </div>
              <div className="kpi-body">
                <div className="kpi-label">Expenses</div>
                <div className="kpi-value" style={{ color: "var(--red-text)" }}>
                  {formatNPR(overall.totalExpenses)}
                </div>
                <div className="kpi-meta">{filteredExpenses.length} entries</div>
              </div>
            </div>
            <div className="kpi-card">
              <div className={`kpi-icon ${overall.netProfit >= 0 ? "green" : "red"}`}>
                {overall.netProfit >= 0 ? <TrendingUp size={21} /> : <TrendingDown size={21} />}
              </div>
              <div className="kpi-body">
                <div className="kpi-label">Net P&amp;L</div>
                <div
                  className="kpi-value"
                  style={{ color: overall.netProfit >= 0 ? "var(--green-text)" : "var(--red-text)" }}
                >
                  {formatNPR(overall.netProfit)}
                </div>
                <div className="kpi-meta">Bank in {formatNPR(overall.collected)}</div>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-badge navy">
                  <BarChart3 size={17} />
                </div>
                <h2 className="card-title">Profit &amp; Loss</h2>
              </div>
            </div>
            <div className="card-body">
              <div className="formula-box">
                <div className="formula-row">
                  <span style={{ fontWeight: 700 }}>Trip Revenue</span>
                  <span className="mono" style={{ fontWeight: 800, color: "var(--brand-primary)" }}>
                    {formatNPR(overall.revenue)}
                  </span>
                </div>
                <div className="formula-row">
                  <span style={{ color: "var(--text-secondary)" }}>Oil / Fuel</span>
                  <span className="mono">-{formatNPR(overall.oilFuel)}</span>
                </div>
                <div className="formula-row">
                  <span style={{ color: "var(--text-secondary)" }}>Maintenance</span>
                  <span className="mono">-{formatNPR(overall.maintenance)}</span>
                </div>
                <div className="formula-row">
                  <span style={{ color: "var(--text-secondary)" }}>Salary</span>
                  <span className="mono">-{formatNPR(overall.salary)}</span>
                </div>
                <div className="formula-row">
                  <span style={{ color: "var(--text-secondary)" }}>Advance</span>
                  <span className="mono">-{formatNPR(overall.advance)}</span>
                </div>
                <div className="formula-row">
                  <span style={{ color: "var(--text-secondary)" }}>Other</span>
                  <span className="mono">-{formatNPR(overall.other)}</span>
                </div>
                <div className="formula-row">
                  <span style={{ fontWeight: 700, color: "var(--red-text)" }}>Total Expenses</span>
                  <span className="mono" style={{ fontWeight: 700, color: "var(--red-text)" }}>
                    -{formatNPR(overall.totalExpenses)}
                  </span>
                </div>
                <div className="formula-row formula-total">
                  <span>NET {overall.netProfit >= 0 ? "PROFIT" : "LOSS"}</span>
                  <span
                    className="mono"
                    style={{
                      fontSize: 18,
                      color: overall.netProfit >= 0 ? "var(--green-text)" : "var(--red-text)",
                    }}
                  >
                    {formatNPR(overall.netProfit)}
                  </span>
                </div>
                <div className="formula-row" style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                  <span>Profit Margin</span>
                  <span className="mono" style={{ fontWeight: 700 }}>
                    {overall.marginPct !== null ? `${overall.marginPct}%` : "—"}
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: BY-VEHICLE MATRIX */}
      {tab === "by-vehicle" && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge">
                <BarChart3 size={17} />
              </div>
              <h2 className="card-title">By Vehicle</h2>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Vehicle</th>
                  <th className="num">Trips</th>
                  <th className="num">Revenue</th>
                  <th className="num">Collected</th>
                  <th className="num">Pending</th>
                  <th className="num">Oil/Fuel</th>
                  <th className="num">Maint.</th>
                  <th className="num">Sal.+Adv.</th>
                  <th className="num">Other</th>
                  <th className="num">Total Exp.</th>
                  <th className="num">Net P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {vehicleMatrix.length === 0 ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: "center", padding: 30, color: "var(--text-muted)" }}>
                      No vehicles registered yet.
                    </td>
                  </tr>
                ) : (
                  vehicleMatrix.map((r) => (
                    <tr key={r.vehicleId}>
                      <td>
                        {r.vehicleId !== "__overhead__" ? (
                          <Link
                            href={`/vehicle/vehicles/${r.vehicleId}`}
                            style={{ fontWeight: 700, color: "var(--brand-primary)" }}
                            className="mono"
                          >
                            {r.plateNumber}
                          </Link>
                        ) : (
                          <strong className="mono">{r.plateNumber}</strong>
                        )}
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{r.modelType}</div>
                      </td>
                      <td className="num mono">
                        {r.tripCount} <span style={{ fontSize: 11, color: "var(--text-muted)" }}>({r.totalDays}d)</span>
                      </td>
                      <td className="num mono" style={{ fontWeight: 700 }}>{formatNPR(r.revenue)}</td>
                      <td className="num mono" style={{ color: "var(--green-text)" }}>{formatNPR(r.collected)}</td>
                      <td className="num mono" style={{ color: r.pending > 0 ? "var(--amber-text)" : "var(--text-muted)" }}>
                        {formatNPR(r.pending)}
                      </td>
                      <td className="num mono">{formatNPR(r.oilFuel)}</td>
                      <td className="num mono">{formatNPR(r.maintenance)}</td>
                      <td className="num mono">{formatNPR(r.salary + r.advance)}</td>
                      <td className="num mono">{formatNPR(r.other)}</td>
                      <td className="num mono" style={{ color: "var(--red-text)", fontWeight: 600 }}>
                        {formatNPR(r.totalExpenses)}
                      </td>
                      <td
                        className="num mono"
                        style={{
                          fontWeight: 800,
                          color: r.netProfit >= 0 ? "var(--green-text)" : "var(--red-text)",
                        }}
                      >
                        {formatNPR(r.netProfit)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {vehicleMatrix.length > 0 && (
                <tfoot>
                  <tr className="vms-total-row">
                    <td>TOTAL</td>
                    <td className="num mono">
                      {vehicleMatrixTotals.trips}{" "}
                      <span style={{ fontSize: 11, fontWeight: 500 }}>({vehicleMatrixTotals.days}d)</span>
                    </td>
                    <td className="num mono">{formatNPR(vehicleMatrixTotals.revenue)}</td>
                    <td className="num mono" style={{ color: "var(--green-text)" }}>
                      {formatNPR(vehicleMatrixTotals.collected)}
                    </td>
                    <td className="num mono" style={{ color: vehicleMatrixTotals.pending > 0 ? "var(--amber-text)" : undefined }}>
                      {formatNPR(vehicleMatrixTotals.pending)}
                    </td>
                    <td className="num mono">{formatNPR(vehicleMatrixTotals.oilFuel)}</td>
                    <td className="num mono">{formatNPR(vehicleMatrixTotals.maintenance)}</td>
                    <td className="num mono">{formatNPR(vehicleMatrixTotals.salAdv)}</td>
                    <td className="num mono">{formatNPR(vehicleMatrixTotals.other)}</td>
                    <td className="num mono" style={{ color: "var(--red-text)" }}>
                      {formatNPR(vehicleMatrixTotals.totalExpenses)}
                    </td>
                    <td
                      className="num mono"
                      style={{
                        color: vehicleMatrixTotals.netProfit >= 0 ? "var(--green-text)" : "var(--red-text)",
                      }}
                    >
                      {formatNPR(vehicleMatrixTotals.netProfit)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: PENDING RECEIVABLES */}
      {tab === "receivables" && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge amber">
                <AlertCircle size={17} />
              </div>
              <div>
                <h2 className="card-title">Pending Receivables</h2>
                <p className="card-subtitle">
                  {pendingReceivables.length} trip(s) · Total Due {formatNPR(overall.pending)}
                </p>
              </div>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Trip #</th>
                  <th>Dates</th>
                  <th>Vehicle</th>
                  <th>Payee &amp; Contact</th>
                  <th className="num">Fare</th>
                  <th className="num">Paid</th>
                  <th className="num">Balance Due</th>
                  <th>Status</th>
                  <th className="num no-print">Collect</th>
                </tr>
              </thead>
              <tbody>
                {pendingReceivables.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: "center", padding: 30, color: "var(--green-text)" }}>
                      ✓ Zero pending receivables in this filtered range.
                    </td>
                  </tr>
                ) : (
                  pendingReceivables.map((t) => (
                    <tr key={t.id}>
                      <td className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)" }}>
                        {t.tripCode}
                      </td>
                      <td>{formatDisplayDate(t.fromDate)} – {formatDisplayDate(t.toDate)}</td>
                      <td className="mono">{t.vehiclePlate}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{t.payeeName}</div>
                        {t.contactNumber && (
                          <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{t.contactNumber}</div>
                        )}
                      </td>
                      <td className="num mono">{formatNPR(t.fare)}</td>
                      <td className="num mono" style={{ color: "var(--green-text)" }}>{formatNPR(t.paidAmount)}</td>
                      <td className="num mono" style={{ fontWeight: 800, color: "var(--red-text)" }}>
                        {formatNPR(t.balanceDue)}
                      </td>
                      <td>
                        <span className={`badge ${t.paymentStatus === "Partial" ? "badge-partial" : "badge-red"}`}>
                          {t.paymentStatus}
                        </span>
                      </td>
                      <td className="num no-print">
                        <button
                          type="button"
                          className="btn btn-primary btn-xs"
                          onClick={() => setPayingTrip(t)}
                        >
                          <CreditCard size={12} /> + Pay
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {pendingReceivables.length > 0 && (
                <tfoot>
                  <tr className="vms-total-row">
                    <td colSpan={4}>TOTAL ({pendingReceivables.length} trips)</td>
                    <td className="num mono">{formatNPR(duesTotals.fare)}</td>
                    <td className="num mono" style={{ color: "var(--green-text)" }}>
                      {formatNPR(duesTotals.paid)}
                    </td>
                    <td className="num mono" style={{ color: "var(--red-text)" }}>
                      {formatNPR(duesTotals.due)}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      )}

      {/* TAB 4: BANK ACCOUNTS */}
      {tab === "accounts" && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge navy">
                <Landmark size={17} />
              </div>
              <h2 className="card-title">Bank Accounts</h2>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm no-print"
              onClick={() => setAccModalOpen(true)}
            >
              <Plus size={14} /> Add Bank Account
            </button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Bank Name</th>
                  <th>Account Number</th>
                  <th className="num">Received (Trips)</th>
                  <th className="num">Paid (Expenses)</th>
                  <th className="num no-print">Action</th>
                </tr>
              </thead>
              <tbody>
                {accountSummary.map((row) => (
                  <tr key={row.account.id}>
                    <td style={{ fontWeight: 700 }}>{row.account.name}</td>
                    <td className="mono">{row.account.accountNumber || "—"}</td>
                    <td className="num mono" style={{ color: "var(--green-text)" }}>
                      {formatNPR(row.inflow)}
                    </td>
                    <td className="num mono" style={{ color: "var(--red-text)" }}>
                      {formatNPR(row.outflow)}
                    </td>
                    <td className="num no-print">
                      <button
                        type="button"
                        className="action-icon-btn delete"
                        disabled={isSaving || state.accounts.length <= 1}
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: `Archive ${row.account.name}?`,
                            message: "Past records will keep the bank account label.",
                            confirmLabel: "Archive",
                            danger: true,
                          });
                          if (ok) await deleteAccount(row.account.id);
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              {accountSummary.length > 0 && (
                <tfoot>
                  <tr className="vms-total-row">
                    <td colSpan={2}>TOTAL</td>
                    <td className="num mono" style={{ color: "var(--green-text)" }}>
                      {formatNPR(accountTotals.inflow)}
                    </td>
                    <td className="num mono" style={{ color: "var(--red-text)" }}>
                      {formatNPR(accountTotals.outflow)}
                    </td>
                    <td className="no-print" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      )}

      {/* TAB 5: BACKUP & AUDIT */}
      {tab === "backup" && (
        <div className="stack-20">
          <section className="card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-badge green">
                  <ShieldCheck size={17} />
                </div>
                <h2 className="card-title">Backup &amp; Restore</h2>
              </div>
            </div>
            <div className="card-body">
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void exportBackupJSON()}
                >
                  <Download size={14} /> Download Full JSON Backup
                </button>
                <a href="/api/vehicle/export" className="btn btn-secondary btn-sm">
                  <FileSpreadsheet size={14} /> Download Full Excel Workbook (.xlsx)
                </a>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload size={14} /> Restore VMS JSON Backup
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleRestoreFile}
                  style={{ display: "none" }}
                />
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-badge navy">
                  <History size={17} />
                </div>
                <h2 className="card-title">Activity Log</h2>
              </div>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>User</th>
                    <th>Action</th>
                    <th>Module</th>
                    <th>Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {state.auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center", padding: 26, color: "var(--text-muted)" }}>
                        No VMS activity logged yet.
                      </td>
                    </tr>
                  ) : (
                    state.auditLogs.slice(0, 40).map((log) => (
                      <tr key={log.id}>
                        <td style={{ whiteSpace: "nowrap", fontSize: 12 }}>
                          {formatDateTime(log.timestamp)}
                        </td>
                        <td style={{ fontWeight: 600 }}>{log.user}</td>
                        <td><span className="badge badge-blue">{log.action}</span></td>
                        <td>{log.module}</td>
                        <td style={{ fontSize: 12.5 }}>{log.summary}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      <VehiclePrintFooter />
      <TripPaymentModal trip={payingTrip} onClose={() => setPayingTrip(null)} />

      {/* Full-Page Add Bank Account Popup Form */}
      {accModalOpen && (
        <div
          className="vms-fullpage-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAccModalOpen(false);
          }}
        >
          <form onSubmit={handleAddAccount} className="vms-fullpage-form">
            <div className="vms-fullpage-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <Landmark size={18} />
                </div>
                <h2 className="card-title">Add Bank Account</h2>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAccModalOpen(false)}>
                <X size={15} /> Close
              </button>
            </div>
            <div className="vms-fullpage-body">
              <div className="vms-fullpage-inner">
                <div className="card">
                  <div className="card-body stack-16">
                    <div className="form-grid-2">
                      <div className="field">
                        <label className="field-label">
                          <span>Bank Name <span className="field-req">*</span></span>
                        </label>
                        <input
                          className="input"
                          value={accName}
                          onChange={(e) => setAccName(e.target.value)}
                          placeholder="e.g., Global IME Bank / Nabil Bank"
                          required
                        />
                      </div>
                      <div className="field">
                        <label className="field-label">Account Number</label>
                        <input
                          className="input mono"
                          value={accNumber}
                          onChange={(e) => setAccNumber(e.target.value)}
                          placeholder="Optional"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="vms-fullpage-footer">
              <div className="vms-fullpage-footer-inner">
                <button type="button" className="btn btn-secondary" onClick={() => setAccModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSaving}>
                  Save Bank Account
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
