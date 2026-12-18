"use client";

import React, { useMemo, useState } from "react";
import {
  Edit3,
  Eye,
  Phone,
  Plus,
  Save,
  Search,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useVehicleStore } from "@/context/VehicleContext";
import { formatNPR } from "@/lib/format";
import { DriverItem, DriverStatus } from "@/types/vehicle";

export default function DriversRegistryPage() {
  const {
    state,
    isSaving,
    formatDisplayDate,
    addDriver,
    updateDriver,
    deleteDriver,
    openQuickExpenseModal,
    confirmAction,
  } = useVehicleStore();

  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DriverItem | null>(null);
  const [inspectDriver, setInspectDriver] = useState<DriverItem | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [defaultVehicleId, setDefaultVehicleId] = useState("");
  const [status, setStatus] = useState<DriverStatus>("Active");
  const [notes, setNotes] = useState("");

  const driverStats = useMemo(() => {
    const map = new Map<
      string,
      { trips: number; days: number; salaryPaid: number; advancesPaid: number }
    >();
    for (const d of state.drivers) {
      map.set(d.id, { trips: 0, days: 0, salaryPaid: 0, advancesPaid: 0 });
    }
    for (const t of state.trips) {
      if (!t.driverId) continue;
      const s = map.get(t.driverId);
      if (s) {
        s.trips += 1;
        s.days += t.days;
      }
    }
    for (const e of state.expenses) {
      if (!e.driverId) continue;
      const s = map.get(e.driverId);
      if (!s) continue;
      if (e.category === "Salary") s.salaryPaid += e.amount;
      else if (e.category === "Advance") s.advancesPaid += e.amount;
    }
    return map;
  }, [state.drivers, state.trips, state.expenses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.drivers.filter((d) => {
      if (!q) return true;
      return `${d.fullName} ${d.phone} ${d.defaultVehiclePlate}`
        .toLowerCase()
        .includes(q);
    });
  }, [state.drivers, search]);

  const openAdd = () => {
    setEditing(null);
    setFullName("");
    setPhone("");
    setDefaultVehicleId("");
    setStatus("Active");
    setNotes("");
    setModalOpen(true);
  };

  const openEdit = (d: DriverItem) => {
    setEditing(d);
    setFullName(d.fullName);
    setPhone(d.phone);
    setDefaultVehicleId(d.defaultVehicleId);
    setStatus(d.status);
    setNotes(d.notes);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      fullName: fullName.trim(),
      phone: phone.trim(),
      licenseNumber: "",
      licenseExpiry: "",
      defaultVehicleId,
      salaryRate: 0,
      allowanceRate: 0,
      status,
      notes: notes.trim(),
    };
    const ok = editing
      ? await updateDriver(editing.id, payload)
      : Boolean(await addDriver(payload));
    if (ok) setModalOpen(false);
  };

  const handleDelete = async (d: DriverItem) => {
    const ok = await confirmAction({
      title: `Delete Driver ${d.fullName}?`,
      message: `Remove ${d.fullName} from the driver registry? Drivers linked to trips or salary logs cannot be deleted.`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (ok) await deleteDriver(d.id);
  };

  const inspectedTrips = useMemo(
    () => (inspectDriver ? state.trips.filter((t) => t.driverId === inspectDriver.id) : []),
    [inspectDriver, state.trips]
  );

  const inspectedPayouts = useMemo(
    () => (inspectDriver ? state.expenses.filter((e) => e.driverId === inspectDriver.id) : []),
    [inspectDriver, state.expenses]
  );

  return (
    <div className="stack-20">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <h1 className="page-title">Drivers</h1>
        <div className="page-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>
            <Plus size={14} /> Add Driver
          </button>
        </div>
      </div>

      {state.drivers.length === 0 ? (
        <div className="card" style={{ padding: 36, textAlign: "center", color: "var(--text-muted)" }}>
          <Users size={30} style={{ margin: "0 auto 8px", opacity: 0.45 }} />
          <div style={{ fontWeight: 700, fontSize: 15, color: "var(--brand-navy)", marginBottom: 12 }}>
            No drivers yet
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>
            <Plus size={14} /> Add Driver
          </button>
        </div>
      ) : (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge navy">
                <Users size={17} />
              </div>
              <h2 className="card-title">{filtered.length} Drivers</h2>
            </div>
          </div>

          <div className="vms-filter-wrap">
            <div className="filter-bar">
              <div className="search-input-wrap" style={{ maxWidth: 380 }}>
                <Search size={15} className="search-input-icon" />
                <input
                  type="text"
                  className="input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search driver name, phone, vehicle..."
                />
              </div>
            </div>
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Driver</th>
                  <th>Default Vehicle</th>
                  <th className="num">Trips</th>
                  <th className="num">Advances</th>
                  <th className="num">Salaries Paid</th>
                  <th>Status</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((d) => {
                  const st = driverStats.get(d.id) ?? {
                    trips: 0,
                    days: 0,
                    salaryPaid: 0,
                    advancesPaid: 0,
                  };

                  return (
                    <tr key={d.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{d.fullName}</div>
                        {d.phone && (
                          <div style={{ fontSize: 11.5, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 4 }}>
                            <Phone size={11} /> {d.phone}
                          </div>
                        )}
                      </td>
                      <td className="mono" style={{ fontWeight: 600 }}>
                        {d.defaultVehiclePlate || "—"}
                      </td>
                      <td className="num mono">
                        <strong>{st.trips}</strong>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{st.days}d</div>
                      </td>
                      <td className="num mono" style={{ color: "var(--amber-text)", fontWeight: 600 }}>
                        {formatNPR(st.advancesPaid)}
                      </td>
                      <td className="num mono" style={{ fontWeight: 700 }}>
                        {formatNPR(st.salaryPaid)}
                      </td>
                      <td>
                        <span className={`badge ${d.status === "Active" ? "badge-paid" : "badge-neutral"}`}>
                          {d.status}
                        </span>
                      </td>
                      <td className="num" style={{ whiteSpace: "nowrap" }}>
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          <button
                            type="button"
                            className="action-icon-btn pay"
                            title="Log Salary or Advance"
                            onClick={() =>
                              openQuickExpenseModal({
                                driverId: d.id,
                                vehicleId: d.defaultVehicleId,
                                category: "Salary",
                              })
                            }
                          >
                            <Wallet size={15} />
                          </button>
                          <button
                            type="button"
                            className="action-icon-btn view"
                            title="View Trips & Salary History"
                            onClick={() => setInspectDriver(d)}
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            type="button"
                            className="action-icon-btn edit"
                            title="Edit Driver"
                            onClick={() => openEdit(d)}
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            type="button"
                            className="action-icon-btn delete"
                            title="Delete Driver"
                            disabled={isSaving}
                            onClick={() => void handleDelete(d)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Full-Page Add / Edit Driver Popup Form */}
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
                  <Users size={18} />
                </div>
                <h2 className="card-title">
                  {editing ? `Edit ${editing.fullName}` : "Add Driver"}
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
                          <span>Full Name <span className="field-req">*</span></span>
                        </label>
                        <input
                          className="input"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Driver name"
                          required
                        />
                      </div>
                      <div className="field">
                        <label className="field-label">Phone Number</label>
                        <input
                          className="input"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="98XXXXXXXX"
                        />
                      </div>
                    </div>

                    <div className="form-grid-2">
                      <div className="field">
                        <label className="field-label">Default Vehicle</label>
                        <select
                          className="select"
                          value={defaultVehicleId}
                          onChange={(e) => setDefaultVehicleId(e.target.value)}
                        >
                          <option value="">None</option>
                          {state.vehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.plateNumber} — {v.modelType}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label className="field-label">Status</label>
                        <select
                          className="select"
                          value={status}
                          onChange={(e) => setStatus(e.target.value as DriverStatus)}
                        >
                          <option value="Active">Active</option>
                          <option value="Inactive">Inactive</option>
                        </select>
                      </div>
                    </div>

                    <div className="field">
                      <label className="field-label">Notes</label>
                      <input
                        className="input"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Optional"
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
                  {isSaving ? "Saving..." : editing ? "Update Driver" : "Save Driver"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Driver History & Salary Modal */}
      {inspectDriver && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setInspectDriver(null)}
        >
          <div className="modal-card wide">
            <div className="modal-header">
              <div className="card-title-group">
                <div className="card-icon-badge navy">
                  <Users size={18} />
                </div>
                <div>
                  <h2 className="card-title">{inspectDriver.fullName} — Trip &amp; Salary Log</h2>
                  {inspectDriver.defaultVehiclePlate && (
                    <p className="card-subtitle">Vehicle: {inspectDriver.defaultVehiclePlate}</p>
                  )}
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setInspectDriver(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body stack-16">
              <div>
                <div className="form-section-title" style={{ marginBottom: 8 }}>
                  Salary &amp; Advance Payouts ({inspectedPayouts.length})
                </div>
                {inspectedPayouts.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                    No salary or advance payouts logged yet.
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Type</th>
                          <th>Vehicle</th>
                          <th>Bank Account</th>
                          <th>Remarks</th>
                          <th className="num">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inspectedPayouts.map((e) => (
                          <tr key={e.id}>
                            <td>{formatDisplayDate(e.date)}</td>
                            <td><span className="badge badge-blue">{e.category}</span></td>
                            <td className="mono">{e.vehiclePlate || "General"}</td>
                            <td>{e.accountName || "Bank"}</td>
                            <td>{e.remarks || "—"}</td>
                            <td className="num mono" style={{ fontWeight: 700 }}>
                              {formatNPR(e.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <div className="form-section-title" style={{ marginBottom: 8 }}>
                  Assigned Trips ({inspectedTrips.length})
                </div>
                {inspectedTrips.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                    No trips assigned yet.
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Trip #</th>
                          <th>Dates</th>
                          <th>Vehicle</th>
                          <th>Payee / Route</th>
                          <th className="num">Fare</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inspectedTrips.map((t) => (
                          <tr key={t.id}>
                            <td className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)" }}>
                              {t.tripCode}
                            </td>
                            <td>
                              {formatDisplayDate(t.fromDate)} – {formatDisplayDate(t.toDate)} ({t.days}d)
                            </td>
                            <td className="mono">{t.vehiclePlate}</td>
                            <td>
                              {t.payeeName}
                              {t.route ? ` · ${t.route}` : ""}
                            </td>
                            <td className="num mono">{formatNPR(t.fare)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  const drv = inspectDriver;
                  setInspectDriver(null);
                  openQuickExpenseModal({
                    driverId: drv.id,
                    vehicleId: drv.defaultVehicleId,
                    category: "Advance",
                  });
                }}
              >
                <Plus size={14} /> Log Advance / Salary
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setInspectDriver(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
