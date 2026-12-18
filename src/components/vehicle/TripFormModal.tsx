"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Plus,
  Route,
  Save,
  X,
} from "lucide-react";
import { useVehicleStore } from "@/context/VehicleContext";
import VehicleDateInput from "@/components/vehicle/VehicleDateInput";
import { calculateTripDays, findScheduleOverlaps } from "@/lib/vehicle/calculations";
import { formatNPR } from "@/lib/format";
import { TripItem } from "@/types/vehicle";

interface TripFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingTrip?: TripItem | null;
  prefillVehicleId?: string;
  prefillDriverId?: string;
}

type QuickPayMode = "unpaid" | "full" | "partial";

export default function TripFormModal({
  isOpen,
  onClose,
  editingTrip = null,
  prefillVehicleId,
  prefillDriverId,
}: TripFormModalProps) {
  const {
    state,
    todayIso,
    isSaving,
    knownPayees,
    addTrip,
    updateTrip,
    formatDisplayDate,
  } = useVehicleStore();

  const activeVehicles = useMemo(
    () => state.vehicles.filter((v) => v.status !== "Inactive" || v.id === editingTrip?.vehicleId),
    [state.vehicles, editingTrip]
  );
  const activeDrivers = useMemo(
    () => state.drivers.filter((d) => d.status !== "Inactive" || d.id === editingTrip?.driverId),
    [state.drivers, editingTrip]
  );

  const defaultBankId =
    state.accounts.find((a) => a.isDefault)?.id || state.accounts[0]?.id || "";

  const initKey = `${isOpen ? "open" : "closed"}_${editingTrip?.id || "new"}_${prefillVehicleId || ""}_${prefillDriverId || ""}`;
  const [lastKey, setLastKey] = useState(initKey);

  const defaultVehId =
    editingTrip?.vehicleId ||
    prefillVehicleId ||
    activeVehicles[0]?.id ||
    "";
  const defaultDrvId =
    editingTrip?.driverId ||
    prefillDriverId ||
    state.drivers.find((d) => d.defaultVehicleId === defaultVehId && d.status === "Active")?.id ||
    "";

  const [fromDate, setFromDate] = useState(editingTrip?.fromDate || todayIso);
  const [toDate, setToDate] = useState(editingTrip?.toDate || todayIso);
  const [vehicleId, setVehicleId] = useState(defaultVehId);
  const [driverId, setDriverId] = useState(defaultDrvId);
  const [route, setRoute] = useState(editingTrip?.route || "");
  const linkedExpense = useMemo(
    () =>
      editingTrip
        ? state.expenses.find((e) => e.tripId === editingTrip.id) ?? null
        : null,
    [editingTrip, state.expenses]
  );

  const [fare, setFare] = useState(editingTrip ? String(editingTrip.fare) : "");
  const [tripExpense, setTripExpense] = useState(
    linkedExpense ? String(linkedExpense.amount) : ""
  );
  const [tripExpenseNote, setTripExpenseNote] = useState(
    linkedExpense && editingTrip && linkedExpense.remarks !== `Trip expense (${editingTrip.tripCode})`
      ? linkedExpense.remarks
      : ""
  );
  const [payeeName, setPayeeName] = useState(editingTrip?.payeeName || "");
  const [contactNumber, setContactNumber] = useState(editingTrip?.contactNumber || "");
  const [remarks, setRemarks] = useState(editingTrip?.remarks || "");

  const [payMode, setPayMode] = useState<QuickPayMode>("unpaid");
  const [partialAmount, setPartialAmount] = useState("");
  const [paidDate, setPaidDate] = useState(todayIso);
  const [accountId, setAccountId] = useState(defaultBankId);
  const [error, setError] = useState<string | null>(null);

  if (lastKey !== initKey) {
    setLastKey(initKey);
    const vId = editingTrip?.vehicleId || prefillVehicleId || activeVehicles[0]?.id || "";
    const dId =
      editingTrip?.driverId ||
      prefillDriverId ||
      state.drivers.find((d) => d.defaultVehicleId === vId && d.status === "Active")?.id ||
      "";
    const exp = editingTrip
      ? state.expenses.find((e) => e.tripId === editingTrip.id) ?? null
      : null;
    setFromDate(editingTrip?.fromDate || todayIso);
    setToDate(editingTrip?.toDate || todayIso);
    setVehicleId(vId);
    setDriverId(dId);
    setRoute(editingTrip?.route || "");
    setFare(editingTrip ? String(editingTrip.fare) : "");
    setTripExpense(exp ? String(exp.amount) : "");
    setTripExpenseNote(
      exp && editingTrip && exp.remarks !== `Trip expense (${editingTrip.tripCode})`
        ? exp.remarks
        : ""
    );
    setPayeeName(editingTrip?.payeeName || "");
    setContactNumber(editingTrip?.contactNumber || "");
    setRemarks(editingTrip?.remarks || "");
    setPayMode("unpaid");
    setPartialAmount("");
    setPaidDate(todayIso);
    setAccountId(defaultBankId);
    setError(null);
  }

  const days = useMemo(() => calculateTripDays(fromDate, toDate), [fromDate, toDate]);

  const overlaps = useMemo(
    () =>
      findScheduleOverlaps(state.trips, {
        fromDate,
        toDate,
        vehicleId,
        driverId,
        excludeTripId: editingTrip?.id,
      }),
    [state.trips, fromDate, toDate, vehicleId, driverId, editingTrip?.id]
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleVehicleChange = (nextVehId: string) => {
    setVehicleId(nextVehId);
    if (!editingTrip) {
      const assigned = state.drivers.find(
        (d) => d.defaultVehicleId === nextVehId && d.status === "Active"
      );
      if (assigned) setDriverId(assigned.id);
    }
  };

  const handlePayeeChange = (val: string) => {
    setPayeeName(val);
    const match = knownPayees.find(
      (p) => p.name.toLowerCase() === val.trim().toLowerCase()
    );
    if (match && match.contact) {
      setContactNumber(match.contact);
    }
  };

  const fareNum = Number(fare) || 0;
  const effectivePaid =
    payMode === "full"
      ? fareNum
      : payMode === "partial"
      ? Number(partialAmount) || 0
      : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fromDate || !toDate) {
      setError("From and To dates are required.");
      return;
    }
    if (toDate < fromDate) {
      setError("To Date cannot be earlier than From Date.");
      return;
    }
    if (!vehicleId) {
      setError("Please select a vehicle.");
      return;
    }
    if (!Number.isFinite(fareNum) || fareNum <= 0) {
      setError("Trip fare must be greater than Rs. 0.");
      return;
    }
    if (!payeeName.trim()) {
      setError("Payee / Client Name is required.");
      return;
    }
    if (!editingTrip && payMode === "partial") {
      if (effectivePaid <= 0 || effectivePaid >= fareNum) {
        setError("Partial amount must be greater than Rs. 0 and less than total fare.");
        return;
      }
    }

    const tripExpenseNum = Number(tripExpense) || 0;
    if (tripExpenseNum < 0 || !Number.isFinite(tripExpenseNum)) {
      setError("Trip expense cannot be negative.");
      return;
    }

    const payload = {
      fromDate,
      toDate,
      vehicleId,
      driverId,
      route: route.trim(),
      fare: fareNum,
      payeeName: payeeName.trim(),
      contactNumber: contactNumber.trim(),
      remarks: remarks.trim(),
      tripExpense: tripExpenseNum,
      tripExpenseNote: tripExpenseNote.trim(),
      ...(!editingTrip && effectivePaid > 0
        ? {
            initialPayment: {
              amount: effectivePaid,
              paidDate: paidDate || fromDate,
              paymentMethod: "Bank" as const,
              accountId: accountId || defaultBankId,
              referenceNo: "",
              remarks: payMode === "full" ? "Full bank payment" : "Advance bank payment",
            },
          }
        : {}),
    };

    const ok = editingTrip
      ? await updateTrip(editingTrip.id, payload)
      : Boolean(await addTrip(payload));

    if (ok) onClose();
  };

  const hasOverlap =
    overlaps.vehicleConflicts.length > 0 || overlaps.driverConflicts.length > 0;

  return (
    <div
      className="vms-fullpage-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={editingTrip ? "Edit Trip" : "New Trip"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form onSubmit={handleSubmit} className="vms-fullpage-form vms-popup-xl">
        <div className="vms-fullpage-header">
          <div className="card-title-group">
            <div className="card-icon-badge">
              <Route size={18} />
            </div>
            <h2 className="card-title">
              {editingTrip ? `Edit ${editingTrip.tripCode}` : "New Trip"}
            </h2>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            <X size={15} /> Close
          </button>
        </div>

        <div className="vms-fullpage-body">
          <div className="vms-fullpage-inner stack-16">
            {error && (
              <div className="callout callout-danger">
                <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            {hasOverlap && (
              <div className="callout callout-warning">
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ fontSize: 12.5 }}>
                  <strong>Overlap Warning:</strong>{" "}
                  {overlaps.vehicleConflicts.map((c) => (
                    <span key={`v_${c.id}`}>
                      {c.vehiclePlate} booked on {c.tripCode} ({formatDisplayDate(c.fromDate)}–{formatDisplayDate(c.toDate)}).{" "}
                    </span>
                  ))}
                  {overlaps.driverConflicts.map((c) => (
                    <span key={`d_${c.id}`}>
                      {c.driverName} assigned on {c.tripCode}.{" "}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Row 1: Dates & Vehicle */}
            <div className="form-grid-3">
              <div className="field">
                <label className="field-label">
                  <span>From Date <span className="field-req">*</span></span>
                  <span className="badge badge-blue">{days}d</span>
                </label>
                <VehicleDateInput
                  value={fromDate}
                  onChange={(d) => {
                    setFromDate(d);
                    if (d && (!toDate || toDate < d)) setToDate(d);
                  }}
                  required
                />
              </div>
              <div className="field">
                <label className="field-label">
                  <span>To Date <span className="field-req">*</span></span>
                </label>
                <VehicleDateInput value={toDate} onChange={setToDate} required />
              </div>
              <div className="field">
                <label className="field-label">
                  <span>Vehicle <span className="field-req">*</span></span>
                </label>
                <select
                  className="select"
                  value={vehicleId}
                  onChange={(e) => handleVehicleChange(e.target.value)}
                  required
                >
                  <option value="">Select vehicle</option>
                  {activeVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plateNumber} — {v.modelType}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 2: Driver, Payee & Fare */}
            <div className="form-grid-3">
              <div className="field">
                <label className="field-label">Driver</label>
                <select
                  className="select"
                  value={driverId}
                  onChange={(e) => setDriverId(e.target.value)}
                >
                  <option value="">Optional</option>
                  {activeDrivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label className="field-label">
                  <span>Payee / Client <span className="field-req">*</span></span>
                </label>
                <input
                  type="text"
                  className="input"
                  list="vms-known-payees"
                  value={payeeName}
                  onChange={(e) => handlePayeeChange(e.target.value)}
                  placeholder="Client or agency name"
                  required
                />
                <datalist id="vms-known-payees">
                  {knownPayees.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.contact || `${p.tripCount} trips`}
                    </option>
                  ))}
                </datalist>
              </div>

              <div className="field">
                <label className="field-label">
                  <span>Fare <span className="field-req">*</span></span>
                </label>
                <div className="input-prefix-wrap">
                  <span className="input-prefix">Rs.</span>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    className="input mono"
                    value={fare}
                    onChange={(e) => setFare(e.target.value)}
                    placeholder="25000"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Row 3: Route, Trip Expense & Payment Toggle */}
            <div className={!editingTrip ? "form-grid-3" : "form-grid-2"}>
              <div className="field">
                <label className="field-label">Route / Destination</label>
                <input
                  type="text"
                  className="input"
                  value={route}
                  onChange={(e) => setRoute(e.target.value)}
                  placeholder="e.g., Nepalgunj – Pokhara"
                />
              </div>

              <div className="field">
                <label className="field-label">Trip Expense</label>
                <div className="input-prefix-wrap">
                  <span className="input-prefix">Rs.</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className="input mono"
                    value={tripExpense}
                    onChange={(e) => setTripExpense(e.target.value)}
                    placeholder="0"
                  />
                </div>
              </div>

              {!editingTrip && (
                <div className="field">
                  <label className="field-label">
                    <span>Bank Payment</span>
                    {fareNum > 0 && (
                      <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: "var(--text-secondary)" }}>
                        Due: {formatNPR(Math.max(0, fareNum - effectivePaid))}
                      </span>
                    )}
                  </label>
                  <div className="segmented">
                    <button
                      type="button"
                      className={`segmented-btn ${payMode === "unpaid" ? "active amber" : ""}`}
                      onClick={() => setPayMode("unpaid")}
                    >
                      Unpaid
                    </button>
                    <button
                      type="button"
                      className={`segmented-btn ${payMode === "full" ? "active green" : ""}`}
                      onClick={() => setPayMode("full")}
                    >
                      Paid Full
                    </button>
                    <button
                      type="button"
                      className={`segmented-btn ${payMode === "partial" ? "active blue" : ""}`}
                      onClick={() => setPayMode("partial")}
                    >
                      Partial
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Payment Details Row (only when Paid Full or Partial on create) */}
            {!editingTrip && payMode !== "unpaid" && (
              <div className="form-section" style={{ padding: "12px 14px" }}>
                <div className={payMode === "partial" ? "form-grid-3" : "form-grid-2"}>
                  {payMode === "partial" && (
                    <div className="field">
                      <label className="field-label">Paid Now *</label>
                      <div className="input-prefix-wrap">
                        <span className="input-prefix">Rs.</span>
                        <input
                          type="number"
                          min="1"
                          step="any"
                          className="input mono"
                          value={partialAmount}
                          onChange={(e) => setPartialAmount(e.target.value)}
                          placeholder="10000"
                          required
                        />
                      </div>
                    </div>
                  )}
                  <div className="field">
                    <label className="field-label">Bank Account</label>
                    <select
                      className="select"
                      value={accountId}
                      onChange={(e) => setAccountId(e.target.value)}
                    >
                      {state.accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label">Paid Date</label>
                    <VehicleDateInput value={paidDate} onChange={setPaidDate} />
                  </div>
                </div>
              </div>
            )}

            {/* Row 4: Contact, Remarks & Trip Expense Remarks */}
            <div className="form-grid-3">
              <div className="field">
                <label className="field-label">Contact Number</label>
                <input
                  type="text"
                  className="input"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  placeholder="98XXXXXXXX"
                />
              </div>
              <div className="field">
                <label className="field-label">Remarks</label>
                <input
                  type="text"
                  className="input"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional notes"
                />
              </div>
              <div className="field">
                <label className="field-label">Trip Expense Remarks</label>
                <input
                  type="text"
                  className="input"
                  value={tripExpenseNote}
                  onChange={(e) => setTripExpenseNote(e.target.value)}
                  placeholder="Toll, food, parking..."
                />
              </div>
            </div>
          </div>
        </div>

        <div className="vms-fullpage-footer">
          <div className="vms-fullpage-footer-inner">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSaving}>
              {editingTrip ? <Save size={15} /> : <Plus size={15} />}
              {isSaving ? "Saving..." : editingTrip ? "Update Trip" : "Save Trip"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
