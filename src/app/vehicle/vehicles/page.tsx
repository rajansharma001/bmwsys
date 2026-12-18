"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Car,
  Edit3,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useVehicleStore } from "@/context/VehicleContext";
import { buildVehiclePnLMatrix } from "@/lib/vehicle/calculations";
import { formatNPR } from "@/lib/format";
import { VehicleItem, VehicleStatus } from "@/types/vehicle";

const STATUSES: VehicleStatus[] = ["Active", "In Maintenance", "Inactive"];

export default function VehiclesRegistryPage() {
  const {
    state,
    isSaving,
    addVehicle,
    updateVehicle,
    deleteVehicle,
    confirmAction,
  } = useVehicleStore();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleItem | null>(null);

  const [plateNumber, setPlateNumber] = useState("");
  const [modelType, setModelType] = useState("");
  const [status, setStatus] = useState<VehicleStatus>("Active");
  const [notes, setNotes] = useState("");

  const pnlByVehicle = useMemo(() => {
    const rows = buildVehiclePnLMatrix(state.vehicles, state.trips, state.expenses);
    return new Map(rows.map((r) => [r.vehicleId, r]));
  }, [state.vehicles, state.trips, state.expenses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.vehicles.filter((v) => {
      if (statusFilter !== "all" && v.status !== statusFilter) return false;
      if (q) {
        const hay = `${v.plateNumber} ${v.modelType} ${v.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.vehicles, search, statusFilter]);

  const openAdd = () => {
    setEditing(null);
    setPlateNumber("");
    setModelType("");
    setStatus("Active");
    setNotes("");
    setModalOpen(true);
  };

  const openEdit = (v: VehicleItem) => {
    setEditing(v);
    setPlateNumber(v.plateNumber);
    setModelType(v.modelType);
    setStatus(v.status);
    setNotes(v.notes);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      plateNumber: plateNumber.trim().toUpperCase(),
      modelType: modelType.trim(),
      seatingCapacity: editing?.seatingCapacity ?? 4,
      status,
      currentOdometer: editing?.currentOdometer ?? 0,
      insuranceExpiry: "",
      taxBluebookExpiry: "",
      routePermitExpiry: "",
      fitnessExpiry: "",
      notes: notes.trim(),
    };
    const ok = editing
      ? await updateVehicle(editing.id, payload)
      : Boolean(await addVehicle(payload));
    if (ok) setModalOpen(false);
  };

  const handleDelete = async (v: VehicleItem) => {
    const ok = await confirmAction({
      title: `Delete Vehicle ${v.plateNumber}?`,
      message: `Remove ${v.plateNumber} (${v.modelType}) from the fleet registry? Vehicles with logged trips or expenses cannot be deleted.`,
      confirmLabel: "Delete Vehicle",
      danger: true,
    });
    if (ok) await deleteVehicle(v.id);
  };

  return (
    <div className="stack-20">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <h1 className="page-title">Vehicles</h1>
        <div className="page-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>
            <Plus size={14} /> Add Vehicle
          </button>
        </div>
      </div>

      {/* Filter Card */}
      <div className="card" style={{ padding: "14px 20px" }}>
        <div className="filter-bar">
          <div className="search-input-wrap">
            <Search size={15} className="search-input-icon" />
            <input
              type="text"
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search plate number, model, notes..."
            />
          </div>
          <select
            className="select"
            style={{ width: "auto", minWidth: 160 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Vehicle Cards Grid */}
      {filtered.length === 0 ? (
        <div className="card" style={{ padding: 36, textAlign: "center", color: "var(--text-muted)" }}>
          <Car size={30} style={{ margin: "0 auto 8px", opacity: 0.45 }} />
          <div style={{ fontWeight: 700, fontSize: 15, color: "var(--brand-navy)", marginBottom: 12 }}>
            No vehicles yet
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>
            <Plus size={14} /> Add Vehicle
          </button>
        </div>
      ) : (
        <div className="vms-card-grid">
          {filtered.map((v) => {
            const pnl = pnlByVehicle.get(v.id);

            return (
              <div key={v.id} className="card">
                <div className="card-header" style={{ padding: "15px 18px" }}>
                  <div>
                    <Link
                      href={`/vehicle/vehicles/${v.id}`}
                      style={{ fontSize: 17, fontWeight: 800, color: "var(--brand-primary)" }}
                      className="mono"
                    >
                      {v.plateNumber}
                    </Link>
                    <div style={{ fontSize: 12.5, color: "var(--text-secondary)", fontWeight: 600 }}>
                      {v.modelType}
                    </div>
                  </div>
                  <span
                    className={`badge ${
                      v.status === "Active"
                        ? "badge-paid"
                        : v.status === "In Maintenance"
                        ? "badge-pending"
                        : "badge-neutral"
                    }`}
                  >
                    {v.status}
                  </span>
                </div>

                <div className="card-body stack-14" style={{ padding: "15px 18px" }}>
                  <div className="form-grid-3" style={{ gap: 8 }}>
                    <div className="vms-doc-pill" style={{ padding: "9px 10px" }}>
                      <span style={{ fontSize: 10.5, color: "var(--text-muted)", fontWeight: 700 }}>
                        REVENUE ({pnl?.tripCount ?? 0})
                      </span>
                      <strong className="mono" style={{ fontSize: 13 }}>
                        {formatNPR(pnl?.revenue ?? 0)}
                      </strong>
                    </div>
                    <div className="vms-doc-pill" style={{ padding: "9px 10px" }}>
                      <span style={{ fontSize: 10.5, color: "var(--text-muted)", fontWeight: 700 }}>
                        EXPENSES
                      </span>
                      <strong className="mono" style={{ fontSize: 13, color: "var(--red-text)" }}>
                        {formatNPR(pnl?.totalExpenses ?? 0)}
                      </strong>
                    </div>
                    <div className="vms-doc-pill" style={{ padding: "9px 10px" }}>
                      <span style={{ fontSize: 10.5, color: "var(--text-muted)", fontWeight: 700 }}>
                        NET P&amp;L
                      </span>
                      <strong
                        className="mono"
                        style={{
                          fontSize: 13,
                          color: (pnl?.netProfit ?? 0) >= 0 ? "var(--green-text)" : "var(--red-text)",
                        }}
                      >
                        {formatNPR(pnl?.netProfit ?? 0)}
                      </strong>
                    </div>
                  </div>

                  {v.notes && (
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {v.notes}
                    </div>
                  )}

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      paddingTop: 10,
                      borderTop: "1px solid var(--border-light)",
                    }}
                  >
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="action-icon-btn edit"
                        title="Edit Vehicle"
                        onClick={() => openEdit(v)}
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        className="action-icon-btn delete"
                        title="Delete Vehicle"
                        disabled={isSaving}
                        onClick={() => void handleDelete(v)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <Link href={`/vehicle/vehicles/${v.id}`} className="btn btn-primary btn-xs">
                      Open P&amp;L <ArrowRight size={13} />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full-Page Add / Edit Vehicle Popup Form */}
      {modalOpen && (
        <div
          className="vms-fullpage-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <form onSubmit={handleSubmit} className="vms-fullpage-form">
            <div className="vms-fullpage-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <Car size={18} />
                </div>
                <h2 className="card-title">
                  {editing ? `Edit ${editing.plateNumber}` : "Add Vehicle"}
                </h2>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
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
                          <span>Plate Number <span className="field-req">*</span></span>
                        </label>
                        <input
                          className="input mono"
                          value={plateNumber}
                          onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                          placeholder="e.g., BA 2 PA 1234"
                          required
                        />
                      </div>
                      <div className="field">
                        <label className="field-label">
                          <span>Model / Type <span className="field-req">*</span></span>
                        </label>
                        <input
                          className="input"
                          value={modelType}
                          onChange={(e) => setModelType(e.target.value)}
                          placeholder="e.g., Mahindra Scorpio / Toyota HiAce"
                          required
                        />
                      </div>
                    </div>

                    <div className="field">
                      <label className="field-label">Status</label>
                      <div className="segmented">
                        {STATUSES.map((s) => (
                          <button
                            key={s}
                            type="button"
                            className={`segmented-btn ${
                              status === s
                                ? s === "Active"
                                  ? "active green"
                                  : s === "In Maintenance"
                                  ? "active amber"
                                  : "active"
                                : ""
                            }`}
                            onClick={() => setStatus(s)}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="field">
                      <label className="field-label">Notes (Optional)</label>
                      <input
                        className="input"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Optional notes..."
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="vms-fullpage-footer">
              <div className="vms-fullpage-footer-inner">
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSaving}>
                  {editing ? <Save size={15} /> : <Plus size={15} />}
                  {isSaving ? "Saving..." : editing ? "Update Vehicle" : "Save Vehicle"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
