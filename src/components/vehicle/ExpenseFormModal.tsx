"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Plus,
  Receipt,
  Save,
  X,
} from "lucide-react";
import { useVehicleStore } from "@/context/VehicleContext";
import VehicleDateInput from "@/components/vehicle/VehicleDateInput";
import { VehicleExpenseCategory, VehicleExpenseItem } from "@/types/vehicle";

interface ExpenseFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingExpense?: VehicleExpenseItem | null;
  prefillVehicleId?: string;
  prefillDriverId?: string;
  prefillCategory?: VehicleExpenseCategory;
}

const CATEGORIES: VehicleExpenseCategory[] = [
  "Oil/Fuel",
  "Maintenance",
  "Salary",
  "Advance",
  "Other",
];

export default function ExpenseFormModal({
  isOpen,
  onClose,
  editingExpense = null,
  prefillVehicleId,
  prefillDriverId,
  prefillCategory,
}: ExpenseFormModalProps) {
  const { state, todayIso, isSaving, addExpense, updateExpense } = useVehicleStore();

  const defaultBankId =
    state.accounts.find((a) => a.isDefault)?.id || state.accounts[0]?.id || "";

  const initKey = `${isOpen ? "open" : "closed"}_${editingExpense?.id || "new"}_${prefillVehicleId || ""}_${prefillDriverId || ""}_${prefillCategory || ""}`;
  const [lastKey, setLastKey] = useState(initKey);

  const [date, setDate] = useState(editingExpense?.date || todayIso);
  const [category, setCategory] = useState<VehicleExpenseCategory>(
    editingExpense?.category || prefillCategory || "Oil/Fuel"
  );
  const [vehicleId, setVehicleId] = useState(
    editingExpense?.vehicleId || prefillVehicleId || ""
  );
  const [driverId, setDriverId] = useState(
    editingExpense?.driverId || prefillDriverId || ""
  );
  const [amount, setAmount] = useState(
    editingExpense ? String(editingExpense.amount) : ""
  );
  const [accountId, setAccountId] = useState(
    editingExpense?.accountId || defaultBankId
  );
  const [remarks, setRemarks] = useState(editingExpense?.remarks || "");
  const [error, setError] = useState<string | null>(null);

  if (lastKey !== initKey) {
    setLastKey(initKey);
    setDate(editingExpense?.date || todayIso);
    setCategory(editingExpense?.category || prefillCategory || "Oil/Fuel");
    setVehicleId(editingExpense?.vehicleId || prefillVehicleId || "");
    setDriverId(editingExpense?.driverId || prefillDriverId || "");
    setAmount(editingExpense ? String(editingExpense.amount) : "");
    setAccountId(editingExpense?.accountId || defaultBankId);
    setRemarks(editingExpense?.remarks || "");
    setError(null);
  }

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isDriverCost = category === "Salary" || category === "Advance";

  const handleDriverSelect = (nextDrvId: string) => {
    setDriverId(nextDrvId);
    const drv = state.drivers.find((d) => d.id === nextDrvId);
    if (drv && !vehicleId && drv.defaultVehicleId) {
      setVehicleId(drv.defaultVehicleId);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const amtNum = Number(amount);
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      setError("Amount must be greater than Rs. 0.");
      return;
    }
    if (isDriverCost && !driverId) {
      setError("Please select a driver.");
      return;
    }

    const payload = {
      date,
      category,
      vehicleId,
      driverId,
      amount: amtNum,
      paymentMethod: "Bank" as const,
      accountId: accountId || defaultBankId,
      odometer: null,
      fuelLiters: null,
      billPhoto: editingExpense?.billPhoto || "",
      remarks: remarks.trim(),
    };

    const ok = editingExpense
      ? await updateExpense(editingExpense.id, payload)
      : Boolean(await addExpense(payload));

    if (ok) onClose();
  };

  return (
    <div
      className="vms-fullpage-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={editingExpense ? "Edit Expense" : "Add Expense"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form onSubmit={handleSubmit} className="vms-fullpage-form">
        <div className="vms-fullpage-header">
          <div className="card-title-group">
            <div className="card-icon-badge amber">
              <Receipt size={18} />
            </div>
            <h2 className="card-title">
              {editingExpense ? `Edit ${editingExpense.voucherNo}` : "Add Expense"}
            </h2>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            <X size={15} /> Close
          </button>
        </div>

        <div className="vms-fullpage-body">
          <div className="vms-fullpage-inner">
            <div className="card">
              <div className="card-body stack-16">
            {error && (
              <div className="callout callout-danger">
                <AlertTriangle size={15} />
                <span>{error}</span>
              </div>
            )}

            {/* 1-Click Category Selector */}
            <div className="segmented">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`segmented-btn ${category === c ? "active blue" : ""}`}
                  onClick={() => setCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* Row 1: Amount & Date */}
            <div className="form-grid-2">
              <div className="field">
                <label className="field-label">
                  <span>Amount <span className="field-req">*</span></span>
                </label>
                <div className="input-prefix-wrap">
                  <span className="input-prefix">Rs.</span>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    className="input mono"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="4500"
                    required
                  />
                </div>
              </div>

              <div className="field">
                <label className="field-label">
                  <span>Date <span className="field-req">*</span></span>
                </label>
                <VehicleDateInput value={date} onChange={setDate} required />
              </div>
            </div>

            {/* Row 2: Vehicle / Driver & Bank Account */}
            <div className="form-grid-2">
              {isDriverCost ? (
                <div className="field">
                  <label className="field-label">
                    <span>Driver <span className="field-req">*</span></span>
                  </label>
                  <select
                    className="select"
                    value={driverId}
                    onChange={(e) => handleDriverSelect(e.target.value)}
                    required
                  >
                    <option value="">Select driver</option>
                    {state.drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="field">
                  <label className="field-label">Vehicle</label>
                  <select
                    className="select"
                    value={vehicleId}
                    onChange={(e) => setVehicleId(e.target.value)}
                  >
                    <option value="">General Overhead</option>
                    {state.vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plateNumber} — {v.modelType}
                      </option>
                    ))}
                  </select>
                </div>
              )}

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
            </div>

            {/* Row 3: Remarks */}
            <div className="field">
              <label className="field-label">Note / Remarks</label>
              <input
                type="text"
                className="input"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={
                  category === "Oil/Fuel"
                    ? "Diesel refill..."
                    : category === "Salary"
                    ? "Monthly salary..."
                    : category === "Advance"
                    ? "Driver advance..."
                    : "Servicing, tire, parts..."
                }
              />
            </div>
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
              {editingExpense ? <Save size={15} /> : <Plus size={15} />}
              {isSaving ? "Saving..." : editingExpense ? "Update Expense" : "Save Expense"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
