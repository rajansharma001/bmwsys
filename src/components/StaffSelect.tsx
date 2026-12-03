"use client";

import React, { useEffect, useState } from "react";
import { UserPlus, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";

interface StaffSelectProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  disabledPlaceholder?: string;
  extraAllowedValue?: string;
}

export default function StaffSelect({
  id,
  label,
  value,
  onChange,
  required = false,
  disabled = false,
  disabledPlaceholder = "Not required",
  extraAllowedValue,
}: StaffSelectProps) {
  const { knownStaff, addStaff, isSaving } = useStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("Booking Staff");
  const [newPhone, setNewPhone] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  // Never include "Admin" in staff dropdowns; preserve an older non-Admin value only while editing
  const options = Array.from(
    new Set(
      [
        ...knownStaff,
        extraAllowedValue && extraAllowedValue.trim().toLowerCase() !== "admin"
          ? extraAllowedValue.trim()
          : "",
      ].filter((v) => v && v.trim().length > 0 && v.trim().toLowerCase() !== "admin")
    )
  );

  const safeValue =
    value && value.trim().toLowerCase() !== "admin" && options.includes(value)
      ? value
      : "";

  const handleSave = async () => {
    const clean = newName.trim();
    if (clean.length < 2) {
      setModalError("Please enter a staff name (at least 2 characters).");
      return;
    }
    if (clean.toLowerCase() === "admin") {
      setModalError('Please enter an actual staff member name rather than "Admin".');
      return;
    }
    setModalError(null);
    const ok = await addStaff({
      name: clean,
      designation: newRole.trim() || "Booking Staff",
      phone: newPhone.trim(),
    });
    if (ok) {
      onChange(clean);
      setNewName("");
      setNewRole("Booking Staff");
      setNewPhone("");
      setModalOpen(false);
    }
  };

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        <span>
          {label} {required && !disabled && <span className="field-req">*</span>}
        </span>
        {!disabled && (
          <button
            type="button"
            className="inline-add-link"
            onClick={() => {
              setModalError(null);
              setModalOpen(true);
            }}
          >
            <UserPlus size={12} /> + Add Staff
          </button>
        )}
      </label>

      <select
        id={id}
        className="select"
        disabled={disabled}
        required={required && !disabled}
        value={disabled ? "" : safeValue}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
      >
        <option value="">
          {disabled
            ? disabledPlaceholder
            : options.length === 0
            ? 'No staff yet — click "+ Add Staff"'
            : "Select staff member..."}
        </option>
        {options.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>

      {modalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${id}-modal-title`}
          onClick={(e) => e.target === e.currentTarget && setModalOpen(false)}
        >
          <div className="modal-card" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <div>
                <h2 id={`${id}-modal-title`} className="card-title">
                  Add New Staff Member
                </h2>
                <p className="card-subtitle">
                  Saved to MongoDB and available in all staff dropdowns
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>
            <div
              className="modal-body stack-14"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleSave();
                }
              }}
            >
              {modalError && (
                <div className="callout callout-danger" role="alert">
                  <span>{modalError}</span>
                </div>
              )}
              <div className="field">
                <label className="field-label" htmlFor={`${id}-new-name`}>
                  <span>
                    Staff Full Name <span className="field-req">*</span>
                  </span>
                </label>
                <input
                  id={`${id}-new-name`}
                  type="text"
                  className="input"
                  placeholder="e.g. Sita Sharma"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="form-grid-2">
                <div className="field">
                  <label className="field-label" htmlFor={`${id}-new-role`}>
                    <span>Role / Designation</span>
                  </label>
                  <input
                    id={`${id}-new-role`}
                    type="text"
                    className="input"
                    placeholder="Booking Staff / Cashier"
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor={`${id}-new-phone`}>
                    <span>Phone (Optional)</span>
                  </label>
                  <input
                    id={`${id}-new-phone`}
                    type="tel"
                    className="input mono"
                    placeholder="98XXXXXXXX"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={isSaving}
                onClick={() => void handleSave()}
              >
                <UserPlus size={15} /> Add Staff
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
