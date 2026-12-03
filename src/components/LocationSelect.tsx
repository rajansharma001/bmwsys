"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, MapPinPlus, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";

interface LocationSelectProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  placeholder?: string;
  onSwap?: () => void;
}

export default function LocationSelect({
  id,
  label,
  value,
  onChange,
  required = true,
  placeholder = "Select location...",
  onSwap,
}: LocationSelectProps) {
  const { state, knownLocations, addLocation, isSaving } = useStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  const codeByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const loc of state.locations || []) {
      if (loc.code) {
        map.set(loc.name.toLowerCase(), loc.code.toUpperCase());
      }
    }
    return map;
  }, [state.locations]);

  const options = useMemo(() => {
    const list = [...knownLocations];
    if (
      value.trim() &&
      !list.some((item) => item.toLowerCase() === value.trim().toLowerCase())
    ) {
      list.push(value.trim());
    }
    return list;
  }, [knownLocations, value]);

  const handleSave = async () => {
    const clean = newName.trim();
    if (clean.length < 2) {
      setModalError("Please enter a city or destination name (at least 2 characters).");
      return;
    }
    setModalError(null);
    const ok = await addLocation({
      name: clean,
      code: newCode.trim().toUpperCase(),
    });
    if (ok) {
      onChange(clean);
      setNewName("");
      setNewCode("");
      setModalOpen(false);
    }
  };

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        <span>
          {label} {required && <span className="field-req">*</span>}
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
          {onSwap && (
            <button
              type="button"
              className="inline-add-link"
              onClick={onSwap}
              title="Swap From and To locations"
            >
              <ArrowRightLeft size={12} /> Swap
            </button>
          )}
          <button
            type="button"
            className="inline-add-link"
            onClick={() => {
              setModalError(null);
              setModalOpen(true);
            }}
          >
            <MapPinPlus size={12} /> + Add
          </button>
        </span>
      </label>

      <select
        id={id}
        className="select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        aria-label={label}
      >
        <option value="">
          {options.length === 0 ? 'No locations yet — click "+ Add"' : placeholder}
        </option>
        {options.map((name) => {
          const code = codeByName.get(name.toLowerCase());
          return (
            <option key={name} value={name}>
              {code ? `${name} (${code})` : name}
            </option>
          );
        })}
      </select>

      {modalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${id}-loc-modal-title`}
          onClick={(e) => e.target === e.currentTarget && setModalOpen(false)}
        >
          <div className="modal-card" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <div>
                <h2 id={`${id}-loc-modal-title`} className="card-title">
                  Add Route Location
                </h2>
                <p className="card-subtitle">
                  Saved to MongoDB and available in all From / To dropdowns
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
              <div className="form-grid-2">
                <div className="field">
                  <label className="field-label" htmlFor={`${id}-loc-name`}>
                    <span>
                      City / Location Name <span className="field-req">*</span>
                    </span>
                  </label>
                  <input
                    id={`${id}-loc-name`}
                    type="text"
                    className="input"
                    placeholder="Enter city or location name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor={`${id}-loc-code`}>
                    <span>Short Code (Optional)</span>
                  </label>
                  <input
                    id={`${id}-loc-code`}
                    type="text"
                    maxLength={10}
                    className="input mono"
                    placeholder="Optional code"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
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
                <MapPinPlus size={15} /> Save Location
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
