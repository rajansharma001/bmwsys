"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CreditCard, Plus, Trash2, X } from "lucide-react";
import { useVehicleStore } from "@/context/VehicleContext";
import VehicleDateInput from "@/components/vehicle/VehicleDateInput";
import { formatNPR } from "@/lib/format";
import { TripItem } from "@/types/vehicle";

interface TripPaymentModalProps {
  trip: TripItem | null;
  onClose: () => void;
}

export default function TripPaymentModal({ trip, onClose }: TripPaymentModalProps) {
  const {
    state,
    todayIso,
    isSaving,
    addTripPayment,
    deleteTripPayment,
    formatDisplayDate,
    confirmAction,
  } = useVehicleStore();

  const liveTrip = useMemo(
    () => (trip ? state.trips.find((t) => t.id === trip.id) ?? trip : null),
    [trip, state.trips]
  );

  const defaultBankId =
    state.accounts.find((a) => a.isDefault)?.id || state.accounts[0]?.id || "";

  const syncKey = `${liveTrip?.id || "none"}_${liveTrip?.balanceDue ?? 0}`;
  const [lastKey, setLastKey] = useState(syncKey);

  const [amount, setAmount] = useState(liveTrip ? String(liveTrip.balanceDue) : "");
  const [paidDate, setPaidDate] = useState(todayIso);
  const [accountId, setAccountId] = useState(defaultBankId);
  const [referenceNo, setReferenceNo] = useState("");
  const [remarks, setRemarks] = useState("");

  if (lastKey !== syncKey) {
    setLastKey(syncKey);
    setAmount(liveTrip && liveTrip.balanceDue > 0 ? String(liveTrip.balanceDue) : "");
    setPaidDate(todayIso);
    setAccountId(defaultBankId);
    setReferenceNo("");
    setRemarks("");
  }

  const paymentRows = useMemo(() => {
    if (!liveTrip) return [];
    const sorted = [...liveTrip.payments].sort((a, b) => {
      const d = a.paidDate.localeCompare(b.paidDate);
      if (d !== 0) return d;
      return a.createdAt.localeCompare(b.createdAt);
    });
    let runningPaid = 0;
    return sorted.map((p, idx) => {
      runningPaid = Math.round((runningPaid + p.amount) * 100) / 100;
      const remaining = Math.max(0, Math.round((liveTrip.fare - runningPaid) * 100) / 100);
      return { payment: p, index: idx + 1, remaining };
    });
  }, [liveTrip]);

  useEffect(() => {
    if (!liveTrip) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [liveTrip, onClose]);

  if (!liveTrip) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) return;
    const ok = await addTripPayment(liveTrip.id, {
      amount: num,
      paidDate,
      paymentMethod: "Bank",
      accountId: accountId || defaultBankId,
      referenceNo: referenceNo.trim(),
      remarks: remarks.trim(),
    });
    if (ok) {
      setReferenceNo("");
      setRemarks("");
    }
  };

  const handleRemovePayment = async (paymentId: string, amt: number) => {
    const confirmed = await confirmAction({
      title: "Remove Bank Payment?",
      message: `Remove ${formatNPR(amt)} payment from ${liveTrip.tripCode}?`,
      confirmLabel: "Remove",
      danger: true,
    });
    if (confirmed) {
      await deleteTripPayment(liveTrip.id, paymentId);
    }
  };

  return (
    <div
      className="vms-fullpage-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Trip Payments"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="vms-fullpage-form">
        <div className="vms-fullpage-header">
          <div className="card-title-group">
            <div className="card-icon-badge green">
              <CreditCard size={18} />
            </div>
            <div>
              <h2 className="card-title" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span>{liveTrip.tripCode} · {liveTrip.payeeName}</span>
                <span
                  className={`badge ${
                    liveTrip.paymentStatus === "Paid"
                      ? "badge-paid"
                      : liveTrip.paymentStatus === "Partial"
                      ? "badge-partial"
                      : "badge-red"
                  }`}
                >
                  {liveTrip.paymentStatus}
                </span>
              </h2>
              <p className="card-subtitle">
                {liveTrip.vehiclePlate} · {formatDisplayDate(liveTrip.fromDate)} – {formatDisplayDate(liveTrip.toDate)}
                {liveTrip.route ? ` · ${liveTrip.route}` : ""}
              </p>
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            <X size={15} /> Close
          </button>
        </div>

        <div className="vms-fullpage-body">
          <div className="vms-fullpage-inner stack-16">
            {/* Summary Strip */}
            <div className="dash-metric-strip" style={{ marginBottom: 0 }}>
              <div className="dash-metric-tile">
                <div className="dash-metric-label">Total Fare</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: "var(--brand-navy)" }}>
                  {formatNPR(liveTrip.fare)}
                </div>
              </div>
              <div className="dash-metric-tile">
                <div className="dash-metric-label">Total Paid ({liveTrip.payments.length})</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: "var(--green-text)" }}>
                  {formatNPR(liveTrip.paidAmount)}
                </div>
              </div>
              <div className="dash-metric-tile">
                <div className="dash-metric-label">Balance Due</div>
                <div
                  className="mono"
                  style={{
                    fontSize: 16,
                    fontWeight: 800,
                    color: liveTrip.balanceDue > 0 ? "var(--red-text)" : "var(--text-muted)",
                  }}
                >
                  {formatNPR(liveTrip.balanceDue)}
                </div>
              </div>
            </div>

            {liveTrip.balanceDue > 0 ? (
              <form onSubmit={handleAdd} className="form-section stack-14" style={{ padding: "14px 16px" }}>
                <div className="form-section-title" style={{ marginBottom: 0 }}>
                  Add Payment
                </div>
                <div className="form-grid-3">
                  <div className="field">
                    <label className="field-label">
                      <span>Amount <span className="field-req">*</span></span>
                    </label>
                    <div className="input-prefix-wrap">
                      <span className="input-prefix">Rs.</span>
                      <input
                        type="number"
                        min="0.01"
                        max={liveTrip.balanceDue}
                        step="any"
                        className="input mono"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label className="field-label">Bank Account</label>
                    <select
                      className="select"
                      value={accountId}
                      onChange={(e) => setAccountId(e.target.value)}
                    >
                      {state.accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label">Paid Date</label>
                    <VehicleDateInput value={paidDate} onChange={setPaidDate} required />
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label">Bank Ref #</label>
                    <input
                      type="text"
                      className="input"
                      value={referenceNo}
                      onChange={(e) => setReferenceNo(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">Remarks</label>
                    <input
                      type="text"
                      className="input"
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="e.g., 2nd installment, advance..."
                    />
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button type="submit" className="btn btn-success btn-sm" disabled={isSaving}>
                    <Plus size={14} /> {isSaving ? "Saving..." : "Record Payment"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="callout callout-success">
                <CheckCircle2 size={16} />
                <span>Fully paid (Rs. 0 balance due).</span>
              </div>
            )}

            {/* Payment History Table */}
            <div>
              <div className="form-section-title" style={{ marginBottom: 8 }}>
                Payment History ({paymentRows.length})
              </div>
              {paymentRows.length === 0 ? (
                <div
                  style={{
                    padding: "20px 14px",
                    textAlign: "center",
                    fontSize: 12.5,
                    color: "var(--text-muted)",
                    border: "1px dashed var(--border-input)",
                    borderRadius: 10,
                  }}
                >
                  No payments recorded yet.
                </div>
              ) : (
                <div className="table-wrap" style={{ border: "1px solid var(--border-light)", borderRadius: 10 }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th style={{ width: 38 }}>#</th>
                        <th>Paid Date</th>
                        <th>Bank</th>
                        <th>Ref #</th>
                        <th>Remarks</th>
                        <th className="num">Amount</th>
                        <th className="num">Remaining</th>
                        <th className="num" style={{ width: 52 }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {paymentRows.map(({ payment: p, index, remaining }) => (
                        <tr key={p.id}>
                          <td className="mono" style={{ color: "var(--text-muted)", fontWeight: 600 }}>
                            {index}
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>{formatDisplayDate(p.paidDate)}</td>
                          <td>
                            <span className="badge badge-blue">{p.accountName || "Bank"}</span>
                          </td>
                          <td className="mono" style={{ fontSize: 12 }}>
                            {p.referenceNo || "—"}
                          </td>
                          <td style={{ fontSize: 12.5 }}>{p.remarks || "—"}</td>
                          <td className="num mono" style={{ fontWeight: 700, color: "var(--green-text)" }}>
                            {formatNPR(p.amount)}
                          </td>
                          <td
                            className="num mono"
                            style={{
                              fontWeight: 600,
                              color: remaining > 0 ? "var(--amber-text)" : "var(--text-muted)",
                            }}
                          >
                            {formatNPR(remaining)}
                          </td>
                          <td className="num">
                            <button
                              type="button"
                              className="action-icon-btn delete"
                              title="Remove payment"
                              disabled={isSaving}
                              onClick={() => handleRemovePayment(p.id, p.amount)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="vms-fullpage-footer">
          <div className="vms-fullpage-footer-inner">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
