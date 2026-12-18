"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Download,
  Edit3,
  Plus,
  Printer,
  Receipt,
  Search,
  Trash2,
} from "lucide-react";
import { useVehicleStore } from "@/context/VehicleContext";
import ExpenseFormModal from "@/components/vehicle/ExpenseFormModal";
import VehicleDateInput from "@/components/vehicle/VehicleDateInput";
import { VehiclePrintFooter, VehiclePrintHeader } from "@/components/vehicle/VehiclePrintHeader";
import TablePagination from "@/components/TablePagination";
import { exportToCSV, formatNPR } from "@/lib/format";
import { VehicleExpenseCategory, VehicleExpenseItem } from "@/types/vehicle";

const CATEGORIES: Array<"all" | VehicleExpenseCategory> = [
  "all",
  "Oil/Fuel",
  "Maintenance",
  "Salary",
  "Advance",
  "Other",
];

export default function VehicleExpensesPage() {
  const {
    state,
    isSaving,
    formatDisplayDate,
    deleteExpense,
    confirmAction,
  } = useVehicleStore();

  const [categoryFilter, setCategoryFilter] = useState<"all" | VehicleExpenseCategory>("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [driverId, setDriverId] = useState("");
  const [accountFilter, setAccountFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<VehicleExpenseItem | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.expenses.filter((e) => {
      if (categoryFilter !== "all" && e.category !== categoryFilter) return false;
      if (dateFrom && e.date < dateFrom) return false;
      if (dateTo && e.date > dateTo) return false;
      if (vehicleId === "__overhead__" && e.vehicleId !== "") return false;
      if (vehicleId && vehicleId !== "__overhead__" && e.vehicleId !== vehicleId) return false;
      if (driverId && e.driverId !== driverId) return false;
      if (accountFilter !== "all" && e.accountId !== accountFilter) return false;
      if (q) {
        const hay = `${e.voucherNo} ${e.category} ${e.vehiclePlate} ${e.driverName} ${e.accountName} ${e.remarks}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.expenses, categoryFilter, search, dateFrom, dateTo, vehicleId, driverId, accountFilter]);

  const summary = useMemo(() => {
    let oil = 0;
    let maint = 0;
    let salAdv = 0;
    let other = 0;
    for (const e of filtered) {
      if (e.category === "Oil/Fuel") oil += e.amount;
      else if (e.category === "Maintenance") maint += e.amount;
      else if (e.category === "Salary" || e.category === "Advance") salAdv += e.amount;
      else other += e.amount;
    }
    return { total: oil + maint + salAdv + other, oil, maint, salAdv, other };
  }, [filtered]);

  const pageSize = 20;
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const hasFilters = Boolean(
    categoryFilter !== "all" || search || dateFrom || dateTo || vehicleId || driverId || accountFilter !== "all"
  );

  const handleReset = () => {
    setCategoryFilter("all");
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setVehicleId("");
    setDriverId("");
    setAccountFilter("all");
    setPage(1);
  };

  const handleExportCSV = () => {
    exportToCSV(
      `VMS_Expenses_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Voucher #",
        "Date",
        "Category",
        "Vehicle",
        "Driver",
        "Amount",
        "Bank Account",
        "Remarks",
      ],
      filtered.map((e) => [
        e.voucherNo,
        e.date,
        e.category,
        e.vehiclePlate || "General Overhead",
        e.driverName,
        e.amount,
        e.accountName || "Bank",
        e.remarks,
      ])
    );
  };

  const handleDelete = async (exp: VehicleExpenseItem) => {
    const ok = await confirmAction({
      title: `Delete Expense ${exp.voucherNo}?`,
      message: `Remove ${exp.category} expense of ${formatNPR(exp.amount)} (${exp.vehiclePlate || "General"})? P&L will update automatically.`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (ok) await deleteExpense(exp.id);
  };

  return (
    <div className="stack-20">
      <VehiclePrintHeader
        title="Fleet Expenses & Driver Salary Ledger"
        subtitle={
          dateFrom || dateTo
            ? `Period: ${dateFrom || "Start"} to ${dateTo || "Present"}`
            : "All Expenses & Salaries"
        }
        metaRight={[{ label: "Total Expenses", value: formatNPR(summary.total) }]}
      />

      <div className="page-header no-print" style={{ marginBottom: 0 }}>
        <h1 className="page-title">Expenses</h1>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCSV}>
            <Download size={14} /> CSV
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
            <Printer size={14} /> PDF
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setEditingExpense(null);
              setModalOpen(true);
            }}
          >
            <Plus size={14} /> Add Expense
          </button>
        </div>
      </div>

      {/* Category Tabs Bar */}
      <div className="no-print">
        <div className="tabs-bar" role="tablist">
          {CATEGORIES.map((cat) => {
            const cnt =
              cat === "all"
                ? state.expenses.length
                : state.expenses.filter((e) => e.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={categoryFilter === cat}
                className={`tab-btn ${categoryFilter === cat ? "active" : ""}`}
                onClick={() => {
                  setCategoryFilter(cat);
                  setPage(1);
                }}
              >
                <span>{cat === "all" ? "All" : cat}</span>
                <span className="tab-count">{cnt}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Expense Ledger Card — Compact Summary Right in Header */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon-badge amber">
              <Receipt size={17} />
            </div>
            <h2 className="card-title">{filtered.length} Entries</h2>
          </div>
          <div className="vms-summary-strip">
            <span className="mono" style={{ color: "var(--red-text)" }}>
              Total <strong>{formatNPR(summary.total)}</strong>
            </span>
            <span className="mono" style={{ color: "var(--text-secondary)" }}>
              Fuel {formatNPR(summary.oil)}
            </span>
            <span className="mono" style={{ color: "var(--text-secondary)" }}>
              Maint {formatNPR(summary.maint)}
            </span>
            <span className="mono" style={{ color: "var(--text-secondary)" }}>
              Salary {formatNPR(summary.salAdv)}
            </span>
            {hasFilters && (
              <button type="button" className="btn btn-ghost btn-xs no-print" onClick={handleReset}>
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="no-print vms-filter-wrap">
          <div className="filter-bar">
            <div className="search-input-wrap">
              <Search size={15} className="search-input-icon" />
              <input
                type="text"
                className="input"
                placeholder="Search voucher #, remarks, vehicle, driver..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <select
              className="select"
              style={{ width: "auto", minWidth: 150 }}
              value={vehicleId}
              onChange={(e) => {
                setVehicleId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Vehicles</option>
              <option value="__overhead__">General Overhead</option>
              {state.vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plateNumber}
                </option>
              ))}
            </select>

            <select
              className="select"
              style={{ width: "auto", minWidth: 140 }}
              value={driverId}
              onChange={(e) => {
                setDriverId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Drivers</option>
              {state.drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName}
                </option>
              ))}
            </select>

            <select
              className="select"
              style={{ width: "auto", minWidth: 145 }}
              value={accountFilter}
              onChange={(e) => {
                setAccountFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Banks</option>
              {state.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <VehicleDateInput
              style={{ width: "auto", minWidth: 140 }}
              placeholder="From date"
              value={dateFrom}
              allowClear
              onChange={(d) => {
                setDateFrom(d);
                setPage(1);
              }}
            />

            <VehicleDateInput
              style={{ width: "auto", minWidth: 140 }}
              placeholder="To date"
              value={dateTo}
              allowClear
              onChange={(d) => {
                setDateTo(d);
                setPage(1);
              }}
            />
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Voucher #</th>
                <th>Date</th>
                <th>Category</th>
                <th>Vehicle / Driver</th>
                <th>Bank Account</th>
                <th>Remarks</th>
                <th className="num">Amount</th>
                <th className="num no-print">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: 34, color: "var(--text-muted)" }}>
                    No expense entries match your filter.
                  </td>
                </tr>
              ) : (
                paged.map((e) => (
                  <tr key={e.id}>
                    <td className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)" }}>
                      <div>{e.voucherNo}</div>
                      {e.tripCode && (
                        <div style={{ fontSize: 10.5, color: "var(--text-muted)", fontWeight: 600 }}>
                          {e.tripCode}
                        </div>
                      )}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>{formatDisplayDate(e.date)}</td>
                    <td>
                      <span
                        className={`badge ${
                          e.category === "Oil/Fuel"
                            ? "badge-amber"
                            : e.category === "Maintenance"
                            ? "badge-red"
                            : e.category === "Salary" || e.category === "Advance"
                            ? "badge-blue"
                            : "badge-neutral"
                        }`}
                      >
                        {e.category}
                      </span>
                    </td>
                    <td>
                      {e.vehicleId ? (
                        <Link
                          href={`/vehicle/vehicles/${e.vehicleId}`}
                          className="mono"
                          style={{ fontWeight: 700, color: "var(--brand-navy)" }}
                        >
                          {e.vehiclePlate}
                        </Link>
                      ) : (
                        <span style={{ fontWeight: 600, color: "var(--text-secondary)" }}>
                          General Overhead
                        </span>
                      )}
                      {e.driverName && (
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                          Driver: {e.driverName}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: 12.5, fontWeight: 600 }}>
                      {e.accountName || "Bank"}
                    </td>
                    <td style={{ fontSize: 12.5, maxWidth: 240 }}>{e.remarks || "—"}</td>
                    <td className="num mono" style={{ fontWeight: 700, color: "var(--red-text)" }}>
                      {formatNPR(e.amount)}
                    </td>
                    <td className="num no-print" style={{ whiteSpace: "nowrap" }}>
                      <div style={{ display: "inline-flex", gap: 6 }}>
                        <button
                          type="button"
                          className="action-icon-btn edit"
                          title="Edit Expense"
                          onClick={() => {
                            setEditingExpense(e);
                            setModalOpen(true);
                          }}
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          className="action-icon-btn delete"
                          title="Delete Expense"
                          disabled={isSaving}
                          onClick={() => void handleDelete(e)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          totalItems={filtered.length}
          page={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </section>

      <VehiclePrintFooter />

      <ExpenseFormModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingExpense(null);
        }}
        editingExpense={editingExpense}
      />
    </div>
  );
}
