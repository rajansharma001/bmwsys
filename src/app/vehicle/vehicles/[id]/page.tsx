"use client";

import React, { use, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Banknote,
  CreditCard,
  Plus,
  Printer,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useVehicleStore } from "@/context/VehicleContext";
import TripPaymentModal from "@/components/vehicle/TripPaymentModal";
import { VehiclePrintFooter, VehiclePrintHeader } from "@/components/vehicle/VehiclePrintHeader";
import { formatNPR } from "@/lib/format";
import { TripItem } from "@/types/vehicle";

export default function VehicleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    state,
    formatDisplayDate,
    openQuickTripModal,
    openQuickExpenseModal,
  } = useVehicleStore();

  const [activeTab, setActiveTab] = useState<"trips" | "expenses">("trips");
  const [payingTrip, setPayingTrip] = useState<TripItem | null>(null);

  const vehicle = useMemo(
    () => state.vehicles.find((v) => v.id === id) ?? null,
    [state.vehicles, id]
  );

  const vehicleTrips = useMemo(
    () => state.trips.filter((t) => t.vehicleId === id),
    [state.trips, id]
  );

  const vehicleExpenses = useMemo(
    () => state.expenses.filter((e) => e.vehicleId === id),
    [state.expenses, id]
  );

  const stats = useMemo(() => {
    const revenue = vehicleTrips.reduce((s, t) => s + t.fare, 0);
    const collected = vehicleTrips.reduce((s, t) => s + t.paidAmount, 0);
    const pending = vehicleTrips.reduce((s, t) => s + t.balanceDue, 0);
    const days = vehicleTrips.reduce((s, t) => s + t.days, 0);
    const totalExpenses = vehicleExpenses.reduce((s, e) => s + e.amount, 0);
    const oilFuel = vehicleExpenses
      .filter((e) => e.category === "Oil/Fuel")
      .reduce((s, e) => s + e.amount, 0);

    return {
      revenue,
      collected,
      pending,
      days,
      totalExpenses,
      oilFuel,
      netProfit: revenue - totalExpenses,
    };
  }, [vehicleTrips, vehicleExpenses]);

  if (!vehicle) {
    return (
      <div className="card" style={{ padding: 40, textAlign: "center" }}>
        <h2 className="card-title">Vehicle Not Found</h2>
        <p className="card-subtitle" style={{ marginBottom: 16 }}>
          The requested vehicle could not be found in the fleet registry.
        </p>
        <Link href="/vehicle/vehicles" className="btn btn-primary btn-sm">
          <ArrowLeft size={14} /> Back to Vehicles
        </Link>
      </div>
    );
  }

  return (
    <div className="stack-20">
      <VehiclePrintHeader
        title={`Vehicle Statement — ${vehicle.plateNumber}`}
        subtitle={vehicle.modelType}
        metaRight={[
          { label: "Total Revenue", value: formatNPR(stats.revenue) },
          { label: "Net Profit/Loss", value: formatNPR(stats.netProfit) },
        ]}
      />

      <div className="page-header no-print" style={{ marginBottom: 0 }}>
        <div>
          <Link
            href="/vehicle/vehicles"
            style={{
              fontSize: 12.5,
              color: "var(--brand-primary)",
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              marginBottom: 4,
            }}
          >
            <ArrowLeft size={13} /> All Vehicles
          </Link>
          <h1 className="page-title mono" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {vehicle.plateNumber}
            <span
              className={`badge ${
                vehicle.status === "Active"
                  ? "badge-paid"
                  : vehicle.status === "In Maintenance"
                  ? "badge-pending"
                  : "badge-neutral"
              }`}
            >
              {vehicle.status}
            </span>
          </h1>
          <p className="page-subtitle">
            {vehicle.modelType}
            {vehicle.notes ? ` · ${vehicle.notes}` : ""}
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openQuickTripModal({ vehicleId: vehicle.id })}
          >
            <Plus size={14} /> Book Trip
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => openQuickExpenseModal({ vehicleId: vehicle.id })}
          >
            <Plus size={14} /> Add Expense
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
            <Printer size={14} /> Print PDF
          </button>
        </div>
      </div>

      {/* Vehicle P&L KPIs */}
      <section className="kpi-grid" style={{ marginBottom: 0 }}>
        <div className="kpi-card">
          <div className="kpi-icon blue">
            <Banknote size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Revenue</div>
            <div className="kpi-value">{formatNPR(stats.revenue)}</div>
            <div className="kpi-meta">
              {vehicleTrips.length} trips · {stats.days}d
            </div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon green">
            <Wallet size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Bank Collected</div>
            <div className="kpi-value" style={{ color: "var(--green-text)" }}>
              {formatNPR(stats.collected)}
            </div>
            <div className="kpi-meta">Due {formatNPR(stats.pending)}</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon red">
            <Receipt size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Expenses</div>
            <div className="kpi-value" style={{ color: "var(--red-text)" }}>
              {formatNPR(stats.totalExpenses)}
            </div>
            <div className="kpi-meta">Fuel {formatNPR(stats.oilFuel)}</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className={`kpi-icon ${stats.netProfit >= 0 ? "teal" : "red"}`}>
            {stats.netProfit >= 0 ? <TrendingUp size={21} /> : <TrendingDown size={21} />}
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Net P&amp;L</div>
            <div
              className="kpi-value"
              style={{ color: stats.netProfit >= 0 ? "var(--green-text)" : "var(--red-text)" }}
            >
              {formatNPR(stats.netProfit)}
            </div>
            <div className="kpi-meta">
              {stats.revenue > 0 ? `${Math.round((stats.netProfit / stats.revenue) * 100)}% margin` : "—"}
            </div>
          </div>
        </div>
      </section>

      {/* Tabs Bar */}
      <div className="no-print">
        <div className="tabs-bar" role="tablist">
          <button
            type="button"
            className={`tab-btn ${activeTab === "trips" ? "active" : ""}`}
            onClick={() => setActiveTab("trips")}
          >
            <span>Trips</span>
            <span className="tab-count">{vehicleTrips.length}</span>
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "expenses" ? "active" : ""}`}
            onClick={() => setActiveTab("expenses")}
          >
            <span>Expenses</span>
            <span className="tab-count">{vehicleExpenses.length}</span>
          </button>
        </div>
      </div>

      {activeTab === "trips" && (
        <section className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Trip #</th>
                  <th>Dates</th>
                  <th>Driver</th>
                  <th>Payee</th>
                  <th>Route</th>
                  <th className="num">Fare</th>
                  <th className="num">Paid</th>
                  <th className="num">Due</th>
                  <th>Status</th>
                  <th className="num no-print">Pay</th>
                </tr>
              </thead>
              <tbody>
                {vehicleTrips.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: "center", padding: 30, color: "var(--text-muted)" }}>
                      No trips recorded for {vehicle.plateNumber} yet.
                    </td>
                  </tr>
                ) : (
                  vehicleTrips.map((t) => (
                    <tr key={t.id}>
                      <td className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)" }}>
                        {t.tripCode}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {formatDisplayDate(t.fromDate)} – {formatDisplayDate(t.toDate)} ({t.days}d)
                      </td>
                      <td>{t.driverName || "—"}</td>
                      <td style={{ fontWeight: 600 }}>{t.payeeName}</td>
                      <td>{t.route || "—"}</td>
                      <td className="num mono" style={{ fontWeight: 700 }}>{formatNPR(t.fare)}</td>
                      <td className="num mono" style={{ color: "var(--green-text)" }}>{formatNPR(t.paidAmount)}</td>
                      <td className="num mono" style={{ color: t.balanceDue > 0 ? "var(--red-text)" : "var(--text-muted)" }}>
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
                      <td className="num no-print">
                        <button
                          type="button"
                          className="action-icon-btn pay"
                          onClick={() => setPayingTrip(t)}
                          title="Record / View Bank Payments"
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
      )}

      {activeTab === "expenses" && (
        <section className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Voucher #</th>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Driver</th>
                  <th>Bank Account</th>
                  <th>Remarks</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {vehicleExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: "center", padding: 30, color: "var(--text-muted)" }}>
                      No expenses recorded for {vehicle.plateNumber} yet.
                    </td>
                  </tr>
                ) : (
                  vehicleExpenses.map((e) => (
                    <tr key={e.id}>
                      <td className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)" }}>
                        {e.voucherNo}
                      </td>
                      <td>{formatDisplayDate(e.date)}</td>
                      <td><span className="badge badge-blue">{e.category}</span></td>
                      <td>{e.driverName || "—"}</td>
                      <td>{e.accountName || "Bank"}</td>
                      <td>{e.remarks || "—"}</td>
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

      <VehiclePrintFooter />
      <TripPaymentModal trip={payingTrip} onClose={() => setPayingTrip(null)} />
    </div>
  );
}
