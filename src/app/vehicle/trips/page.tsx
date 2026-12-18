"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  List,
  Plus,
  Printer,
  Route,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useVehicleStore } from "@/context/VehicleContext";
import TripFormModal from "@/components/vehicle/TripFormModal";
import TripPaymentModal from "@/components/vehicle/TripPaymentModal";
import VehicleDateInput from "@/components/vehicle/VehicleDateInput";
import { VehiclePrintFooter, VehiclePrintHeader } from "@/components/vehicle/VehiclePrintHeader";
import TablePagination from "@/components/TablePagination";
import { exportToCSV, formatNPR } from "@/lib/format";
import { TripItem } from "@/types/vehicle";

function getInitialParam(key: string, fallback = ""): string {
  if (typeof window === "undefined") return fallback;
  return new URLSearchParams(window.location.search).get(key) || fallback;
}

export default function VehicleTripsPage() {
  const {
    state,
    isSaving,
    formatDisplayDate,
    deleteTrip,
    confirmAction,
  } = useVehicleStore();

  const [statusFilter, setStatusFilter] = useState<string>(() => getInitialParam("status", "all"));
  const [search, setSearch] = useState<string>(() => getInitialParam("q", ""));
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [driverId, setDriverId] = useState("");
  const [accountFilter, setAccountFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<TripItem | null>(null);
  const [payingTrip, setPayingTrip] = useState<TripItem | null>(null);
  const [viewingTripId, setViewingTripId] = useState<string | null>(null);

  const viewingTrip = useMemo(
    () => (viewingTripId ? state.trips.find((t) => t.id === viewingTripId) ?? null : null),
    [viewingTripId, state.trips]
  );

  const filteredTrips = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.trips.filter((t) => {
      if (statusFilter === "pending" && t.balanceDue <= 0) return false;
      if (
        statusFilter !== "all" &&
        statusFilter !== "pending" &&
        t.paymentStatus !== statusFilter
      ) {
        return false;
      }
      if (dateFrom && t.fromDate < dateFrom) return false;
      if (dateTo && t.fromDate > dateTo) return false;
      if (vehicleId && t.vehicleId !== vehicleId) return false;
      if (driverId && t.driverId !== driverId) return false;
      if (
        accountFilter !== "all" &&
        !t.payments.some((p) => p.accountId === accountFilter)
      ) {
        return false;
      }
      if (q) {
        const hay = `${t.tripCode} ${t.payeeName} ${t.contactNumber} ${t.vehiclePlate} ${t.vehicleModel} ${t.driverName} ${t.route} ${t.remarks}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.trips, statusFilter, search, dateFrom, dateTo, vehicleId, driverId, accountFilter]);

  const tripExpenseMap = useMemo(() => {
    const map = new Map<string, { amount: number; remarks: string }>();
    for (const e of state.expenses) {
      if (!e.tripId) continue;
      const prev = map.get(e.tripId);
      if (prev) {
        prev.amount += e.amount;
        if (e.remarks && !prev.remarks) prev.remarks = e.remarks;
      } else {
        map.set(e.tripId, { amount: e.amount, remarks: e.remarks || "" });
      }
    }
    return map;
  }, [state.expenses]);

  const totals = useMemo(() => {
    return {
      count: filteredTrips.length,
      days: filteredTrips.reduce((s, t) => s + t.days, 0),
      fare: filteredTrips.reduce((s, t) => s + t.fare, 0),
      paid: filteredTrips.reduce((s, t) => s + t.paidAmount, 0),
      due: filteredTrips.reduce((s, t) => s + t.balanceDue, 0),
      expense: filteredTrips.reduce((s, t) => s + (tripExpenseMap.get(t.id)?.amount ?? 0), 0),
    };
  }, [filteredTrips, tripExpenseMap]);

  const pageSize = 20;
  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredTrips.length / pageSize)));
  const pagedTrips = filteredTrips.slice((safePage - 1) * pageSize, safePage * pageSize);

  const hasFilters = Boolean(
    search || dateFrom || dateTo || vehicleId || driverId || accountFilter !== "all" || statusFilter !== "all"
  );

  const handleResetFilters = () => {
    setStatusFilter("all");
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
      `VMS_Trips_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Trip #",
        "From Date",
        "To Date",
        "Days",
        "Vehicle",
        "Driver",
        "Route",
        "Payee",
        "Contact",
        "Fare",
        "Paid",
        "Balance Due",
        "Trip Expense",
        "Expense Remarks",
        "Status",
        "Remarks",
      ],
      filteredTrips.map((t) => {
        const exp = tripExpenseMap.get(t.id);
        return [
          t.tripCode,
          t.fromDate,
          t.toDate,
          t.days,
          t.vehiclePlate,
          t.driverName,
          t.route,
          t.payeeName,
          t.contactNumber,
          t.fare,
          t.paidAmount,
          t.balanceDue,
          exp?.amount ?? 0,
          exp?.remarks ?? "",
          t.paymentStatus,
          t.remarks,
        ];
      })
    );
  };

  const excelHref = useMemo(() => {
    const p = new URLSearchParams();
    if (dateFrom) p.set("from", dateFrom);
    if (dateTo) p.set("to", dateTo);
    if (vehicleId) p.set("vehicleId", vehicleId);
    if (driverId) p.set("driverId", driverId);
    if (statusFilter !== "all") p.set("status", statusFilter);
    if (accountFilter !== "all") p.set("accountId", accountFilter);
    return `/api/vehicle/export?${p.toString()}`;
  }, [dateFrom, dateTo, vehicleId, driverId, statusFilter, accountFilter]);

  const handleDelete = async (trip: TripItem) => {
    const ok = await confirmAction({
      title: `Delete Trip ${trip.tripCode}?`,
      message: `Delete ${trip.tripCode} (${trip.vehiclePlate} · ${trip.payeeName} · ${formatNPR(trip.fare)}) and all its logged payments?`,
      confirmLabel: "Delete Trip",
      danger: true,
    });
    if (ok) await deleteTrip(trip.id);
  };

  return (
    <div className="stack-20">
      <VehiclePrintHeader
        title="Trips & Payments Ledger"
        subtitle={
          dateFrom || dateTo
            ? `Period: ${dateFrom || "Start"} to ${dateTo || "Present"}`
            : "All Recorded Trips"
        }
        metaRight={[
          { label: "Total Fare", value: formatNPR(totals.fare) },
          { label: "Balance Due", value: formatNPR(totals.due) },
        ]}
      />

      <div className="page-header no-print" style={{ marginBottom: 0 }}>
        <h1 className="page-title">Trips</h1>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCSV}>
            <Download size={14} /> CSV
          </button>
          <a href={excelHref} className="btn btn-secondary btn-sm">
            <FileSpreadsheet size={14} /> Excel
          </a>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
            <Printer size={14} /> PDF
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setEditingTrip(null);
              setTripModalOpen(true);
            }}
          >
            <Plus size={14} /> New Trip
          </button>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="no-print">
        <div className="tabs-bar" role="tablist">
          {[
            { key: "all", label: "All", count: state.trips.length },
            {
              key: "pending",
              label: "Pending",
              count: state.trips.filter((t) => t.balanceDue > 0).length,
            },
            {
              key: "Unpaid",
              label: "Unpaid",
              count: state.trips.filter((t) => t.paymentStatus === "Unpaid").length,
            },
            {
              key: "Partial",
              label: "Partial",
              count: state.trips.filter((t) => t.paymentStatus === "Partial").length,
            },
            {
              key: "Paid",
              label: "Paid",
              count: state.trips.filter((t) => t.paymentStatus === "Paid").length,
            },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.key}
              className={`tab-btn ${statusFilter === tab.key ? "active" : ""}`}
              onClick={() => {
                setStatusFilter(tab.key);
                setPage(1);
              }}
            >
              <span>{tab.label}</span>
              <span className="tab-count">{tab.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Trips Table Card — Compact Summary Right in Header */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon-badge navy">
              <List size={17} />
            </div>
            <h2 className="card-title">
              {totals.count} Trips · {totals.days}d
            </h2>
          </div>
          <div className="vms-summary-strip">
            <span className="mono">
              Fare <strong>{formatNPR(totals.fare)}</strong>
            </span>
            <span className="mono" style={{ color: "var(--green-text)" }}>
              Paid <strong>{formatNPR(totals.paid)}</strong>
            </span>
            <span className="mono" style={{ color: totals.due > 0 ? "var(--red-text)" : "var(--text-muted)" }}>
              Due <strong>{formatNPR(totals.due)}</strong>
            </span>
            <span className="mono" style={{ color: totals.expense > 0 ? "var(--amber-text)" : "var(--text-muted)" }}>
              Exp <strong>{formatNPR(totals.expense)}</strong>
            </span>
            {hasFilters && (
              <button type="button" className="btn btn-ghost btn-xs no-print" onClick={handleResetFilters}>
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
                placeholder="Search trip #, payee, phone, plate, driver, route..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <select
              className="select"
              style={{ width: "auto", minWidth: 145 }}
              aria-label="Filter by vehicle"
              value={vehicleId}
              onChange={(e) => {
                setVehicleId(e.target.value);
                setPage(1);
              }}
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
              style={{ width: "auto", minWidth: 140 }}
              aria-label="Filter by driver"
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
              aria-label="Filter by bank account"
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
                <th>Trip #</th>
                <th>Date</th>
                <th>Vehicle</th>
                <th>Payee</th>
                <th className="num">Fare</th>
                <th>Status</th>
                <th className="num no-print">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pagedTrips.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: 34, color: "var(--text-muted)" }}>
                    No trips match your current filter.
                  </td>
                </tr>
              ) : (
                pagedTrips.map((t) => (
                  <tr key={t.id}>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <div className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)" }}>
                        {t.tripCode}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600 }}>
                        {t.days}d
                      </div>
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <div style={{ fontSize: 12.5 }}>{formatDisplayDate(t.fromDate)}</div>
                      {t.toDate !== t.fromDate && (
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                          to {formatDisplayDate(t.toDate)}
                        </div>
                      )}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <Link
                        href={`/vehicle/vehicles/${t.vehicleId}`}
                        className="mono"
                        style={{ fontWeight: 700, color: "var(--brand-navy)" }}
                      >
                        {t.vehiclePlate}
                      </Link>
                    </td>
                    <td style={{ fontWeight: 600 }}>{t.payeeName}</td>
                    <td className="num mono" style={{ whiteSpace: "nowrap" }}>
                      <div style={{ fontWeight: 700 }}>{formatNPR(t.fare)}</div>
                      {t.balanceDue > 0 && (
                        <div style={{ fontSize: 11, color: "var(--red-text)", fontWeight: 600 }}>
                          Due {formatNPR(t.balanceDue)}
                        </div>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => setPayingTrip(t)}
                        title="View / add payments"
                        className={`badge ${
                          t.paymentStatus === "Paid"
                            ? "badge-paid"
                            : t.paymentStatus === "Partial"
                            ? "badge-partial"
                            : "badge-red"
                        }`}
                        style={{ cursor: "pointer", border: "none" }}
                      >
                        {t.paymentStatus}
                      </button>
                    </td>
                    <td className="num no-print" style={{ whiteSpace: "nowrap" }}>
                      <div style={{ display: "inline-flex", gap: 5, alignItems: "center" }}>
                        <button
                          type="button"
                          className="action-icon-btn view"
                          onClick={() => setViewingTripId(t.id)}
                          title="View Details"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          className="action-icon-btn pay"
                          onClick={() => setPayingTrip(t)}
                          title="Payments"
                        >
                          <CreditCard size={15} />
                        </button>
                        <button
                          type="button"
                          className="action-icon-btn edit"
                          title="Edit Trip"
                          onClick={() => {
                            setEditingTrip(t);
                            setTripModalOpen(true);
                          }}
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          className="action-icon-btn delete"
                          title="Delete Trip"
                          disabled={isSaving}
                          onClick={() => void handleDelete(t)}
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
          totalItems={filteredTrips.length}
          page={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </section>

      <VehiclePrintFooter />

      <TripFormModal
        isOpen={tripModalOpen}
        onClose={() => {
          setTripModalOpen(false);
          setEditingTrip(null);
        }}
        editingTrip={editingTrip}
      />

      <TripPaymentModal trip={payingTrip} onClose={() => setPayingTrip(null)} />

      {/* View All Trip Details Popup */}
      {viewingTrip && (() => {
        const exp = tripExpenseMap.get(viewingTrip.id);
        const expNote =
          exp?.remarks && exp.remarks !== `Trip expense (${viewingTrip.tripCode})`
            ? exp.remarks
            : "";
        const sortedPayments = [...viewingTrip.payments].sort((a, b) => {
          const d = a.paidDate.localeCompare(b.paidDate);
          return d !== 0 ? d : a.createdAt.localeCompare(b.createdAt);
        });
        let runningPaid = 0;
        return (
          <div
            className="vms-fullpage-overlay no-print"
            role="dialog"
            aria-modal="true"
            aria-label={`Trip ${viewingTrip.tripCode} Details`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setViewingTripId(null);
            }}
          >
            <div className="vms-fullpage-form">
              <div className="vms-fullpage-header">
                <div className="card-title-group">
                  <div className="card-icon-badge">
                    <Route size={18} />
                  </div>
                  <h2 className="card-title" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span className="mono">{viewingTrip.tripCode}</span>
                    <span>· {viewingTrip.payeeName}</span>
                    <span
                      className={`badge ${
                        viewingTrip.paymentStatus === "Paid"
                          ? "badge-paid"
                          : viewingTrip.paymentStatus === "Partial"
                          ? "badge-partial"
                          : "badge-red"
                      }`}
                    >
                      {viewingTrip.paymentStatus}
                    </span>
                  </h2>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setViewingTripId(null)}>
                  <X size={15} /> Close
                </button>
              </div>

              <div className="vms-fullpage-body">
                <div className="vms-fullpage-inner stack-16">
                  {/* 4-Tile Financial Summary */}
                  <div className="form-grid-4" style={{ gap: 10 }}>
                    <div className="dash-metric-tile">
                      <div className="dash-metric-label">Fare</div>
                      <div className="mono" style={{ fontSize: 15, fontWeight: 800, color: "var(--brand-navy)" }}>
                        {formatNPR(viewingTrip.fare)}
                      </div>
                    </div>
                    <div className="dash-metric-tile">
                      <div className="dash-metric-label">Paid</div>
                      <div className="mono" style={{ fontSize: 15, fontWeight: 800, color: "var(--green-text)" }}>
                        {formatNPR(viewingTrip.paidAmount)}
                      </div>
                    </div>
                    <div className="dash-metric-tile">
                      <div className="dash-metric-label">Balance Due</div>
                      <div
                        className="mono"
                        style={{
                          fontSize: 15,
                          fontWeight: 800,
                          color: viewingTrip.balanceDue > 0 ? "var(--red-text)" : "var(--text-muted)",
                        }}
                      >
                        {formatNPR(viewingTrip.balanceDue)}
                      </div>
                    </div>
                    <div className="dash-metric-tile">
                      <div className="dash-metric-label">Trip Expense</div>
                      <div
                        className="mono"
                        style={{
                          fontSize: 15,
                          fontWeight: 800,
                          color: (exp?.amount ?? 0) > 0 ? "var(--amber-text)" : "var(--text-muted)",
                        }}
                      >
                        {formatNPR(exp?.amount ?? 0)}
                      </div>
                    </div>
                  </div>

                  {/* Trip Fields Grid */}
                  <div className="form-section form-grid-3" style={{ gap: "12px 18px" }}>
                    <div className="receipt-kv">
                      <span className="receipt-k">From Date</span>
                      <span className="receipt-v">{formatDisplayDate(viewingTrip.fromDate)}</span>
                    </div>
                    <div className="receipt-kv">
                      <span className="receipt-k">To Date</span>
                      <span className="receipt-v">{formatDisplayDate(viewingTrip.toDate)}</span>
                    </div>
                    <div className="receipt-kv">
                      <span className="receipt-k">Duration</span>
                      <span className="receipt-v">
                        {viewingTrip.days} {viewingTrip.days === 1 ? "day" : "days"}
                      </span>
                    </div>
                    <div className="receipt-kv">
                      <span className="receipt-k">Vehicle</span>
                      <Link
                        href={`/vehicle/vehicles/${viewingTrip.vehicleId}`}
                        className="receipt-v mono"
                        style={{ color: "var(--brand-primary)" }}
                      >
                        {viewingTrip.vehiclePlate}
                        {viewingTrip.vehicleModel ? ` (${viewingTrip.vehicleModel})` : ""}
                      </Link>
                    </div>
                    <div className="receipt-kv">
                      <span className="receipt-k">Driver</span>
                      <span className="receipt-v">{viewingTrip.driverName || "—"}</span>
                    </div>
                    <div className="receipt-kv">
                      <span className="receipt-k">Route</span>
                      <span className="receipt-v">{viewingTrip.route || "—"}</span>
                    </div>
                    <div className="receipt-kv">
                      <span className="receipt-k">Payee / Client</span>
                      <span className="receipt-v">{viewingTrip.payeeName}</span>
                    </div>
                    <div className="receipt-kv">
                      <span className="receipt-k">Contact</span>
                      <span className="receipt-v mono">{viewingTrip.contactNumber || "—"}</span>
                    </div>
                    <div className="receipt-kv">
                      <span className="receipt-k">Expense Remarks</span>
                      <span className="receipt-v">{expNote || "—"}</span>
                    </div>
                    {viewingTrip.remarks && (
                      <div className="receipt-kv" style={{ gridColumn: "1 / -1" }}>
                        <span className="receipt-k">Remarks</span>
                        <span className="receipt-v">{viewingTrip.remarks}</span>
                      </div>
                    )}
                  </div>

                  {/* Payment History */}
                  <div>
                    <div className="form-section-title" style={{ marginBottom: 8 }}>
                      Payment History ({sortedPayments.length})
                    </div>
                    {sortedPayments.length === 0 ? (
                      <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                        No payments recorded yet.
                      </div>
                    ) : (
                      <div className="table-wrap" style={{ border: "1px solid var(--border-light)", borderRadius: 10 }}>
                        <table className="table">
                          <thead>
                            <tr>
                              <th style={{ width: 34 }}>#</th>
                              <th>Date</th>
                              <th>Bank</th>
                              <th>Ref #</th>
                              <th>Remarks</th>
                              <th className="num">Amount</th>
                              <th className="num">Remaining</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sortedPayments.map((p, idx) => {
                              runningPaid = Math.round((runningPaid + p.amount) * 100) / 100;
                              const rem = Math.max(0, Math.round((viewingTrip.fare - runningPaid) * 100) / 100);
                              return (
                                <tr key={p.id}>
                                  <td className="mono" style={{ color: "var(--text-muted)" }}>{idx + 1}</td>
                                  <td style={{ whiteSpace: "nowrap" }}>{formatDisplayDate(p.paidDate)}</td>
                                  <td><span className="badge badge-blue">{p.accountName || "Bank"}</span></td>
                                  <td className="mono" style={{ fontSize: 12 }}>{p.referenceNo || "—"}</td>
                                  <td style={{ fontSize: 12.5 }}>{p.remarks || "—"}</td>
                                  <td className="num mono" style={{ fontWeight: 700, color: "var(--green-text)" }}>
                                    {formatNPR(p.amount)}
                                  </td>
                                  <td className="num mono" style={{ color: rem > 0 ? "var(--amber-text)" : "var(--text-muted)" }}>
                                    {formatNPR(rem)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="vms-fullpage-footer">
                <div className="vms-fullpage-footer-inner">
                  <button
                    type="button"
                    className="btn btn-success btn-sm"
                    onClick={() => {
                      const t = viewingTrip;
                      setViewingTripId(null);
                      setPayingTrip(t);
                    }}
                  >
                    <CreditCard size={14} /> Payments
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      const t = viewingTrip;
                      setViewingTripId(null);
                      setEditingTrip(t);
                      setTripModalOpen(true);
                    }}
                  >
                    <Edit3 size={14} /> Edit
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setViewingTripId(null)}>
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
