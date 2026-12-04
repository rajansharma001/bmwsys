"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Zap,
} from "lucide-react";
import { AddTicketInput, useStore } from "@/context/StoreContext";
import { formatNPR, generateSuggestedTicketNumber } from "@/lib/format";
import { PaymentMethod, PaymentStatus, Ticket } from "@/types";
import StaffSelect from "@/components/StaffSelect";
import LocationSelect from "@/components/LocationSelect";
import DateInput from "@/components/DateInput";

interface TicketFormProps {
  compact?: boolean;
  editingTicket?: Ticket | null;
  onSuccess?: (ticket?: Ticket, keepOpen?: boolean) => void;
  onCancelEdit?: () => void;
}

const TICKET_DIGITS_REGEX = /^\d{6,15}$/;
const PREFS_KEY = "bmwt_ticket_entry_prefs_v1";

interface EntryPrefs {
  whoBooked?: string;
  whoReceivedPayment?: string;
  paymentMethod?: PaymentMethod;
  bankAccountId?: string;
}

function loadPrefs(): EntryPrefs {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    return raw ? (JSON.parse(raw) as EntryPrefs) : {};
  } catch {
    return {};
  }
}

function savePrefs(prefs: EntryPrefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

const STATUS_OPTIONS: Array<{
  value: PaymentStatus;
  label: string;
  activeClass: string;
}> = [
  { value: "Paid", label: "Paid", activeClass: "green" },
  { value: "Pending", label: "Pending", activeClass: "amber" },
  { value: "Partially Paid", label: "Partial", activeClass: "blue" },
  { value: "Refund", label: "Refund", activeClass: "red" },
];

const METHOD_OPTIONS: Array<{ value: Exclude<PaymentMethod, "None">; label: string }> = [
  { value: "Cash", label: "Cash" },
  { value: "Bank Transfer", label: "Bank" },
  { value: "QR Payment", label: "QR" },
  { value: "eSewa", label: "eSewa" },
];

export default function TicketForm({
  compact = false,
  editingTicket = null,
  onSuccess,
  onCancelEdit,
}: TicketFormProps) {
  const {
    state,
    isSaving,
    selectedDate,
    knownStaff,
    defaultBankAccount,
    addTicket,
    updateTicket,
  } = useStore();

  const passengerInputRef = useRef<HTMLInputElement>(null);
  const submitModeRef = useRef<"next" | "done">("next");
  const defaultStaffName = knownStaff[0] || "";

  const buildFreshForm = (keepRoute?: { from: string; to: string; rate: number }): AddTicketInput => {
    const prefs = loadPrefs();
    const bookedStaff =
      prefs.whoBooked && knownStaff.includes(prefs.whoBooked)
        ? prefs.whoBooked
        : defaultStaffName;
    const recvStaff =
      prefs.whoReceivedPayment && knownStaff.includes(prefs.whoReceivedPayment)
        ? prefs.whoReceivedPayment
        : bookedStaff;
    const method: PaymentMethod =
      prefs.paymentMethod && prefs.paymentMethod !== "None"
        ? prefs.paymentMethod
        : "Cash";
    const rate = keepRoute?.rate ?? 0;

    return {
      dateOfBooking: selectedDate,
      ticketNumber: generateSuggestedTicketNumber(
        state.tickets.map((t) => t.ticketNumber),
        selectedDate
      ),
      customerName: "",
      fromLocation: keepRoute?.from ?? "",
      toLocation: keepRoute?.to ?? "",
      rate,
      paidAmount: rate,
      refundAmount: 0,
      whoBooked: bookedStaff,
      paymentStatus: "Paid",
      paymentMethod: method,
      bankAccountId: prefs.bankAccountId || defaultBankAccount?.id || "",
      dateOfPayment: selectedDate,
      payingName: "",
      contactNumber: "",
      whoReceivedPayment: recvStaff,
      remarks: "",
    };
  };

  const [form, setForm] = useState<AddTicketInput>(() =>
    editingTicket
      ? {
          dateOfBooking: editingTicket.dateOfBooking,
          ticketNumber: editingTicket.ticketNumber,
          customerName: editingTicket.customerName,
          fromLocation: editingTicket.fromLocation,
          toLocation: editingTicket.toLocation,
          rate: editingTicket.rate,
          paidAmount: editingTicket.paidAmount,
          refundAmount: editingTicket.refundAmount || 0,
          whoBooked:
            editingTicket.whoBooked?.toLowerCase() === "admin"
              ? defaultStaffName
              : editingTicket.whoBooked,
          paymentStatus: editingTicket.paymentStatus,
          paymentMethod: editingTicket.paymentMethod,
          bankAccountId: editingTicket.bankAccountId || defaultBankAccount?.id || "",
          dateOfPayment: editingTicket.dateOfPayment,
          payingName: editingTicket.payingName,
          contactNumber: editingTicket.contactNumber,
          whoReceivedPayment:
            editingTicket.whoReceivedPayment?.toLowerCase() === "admin"
              ? defaultStaffName
              : editingTicket.whoReceivedPayment,
          remarks: editingTicket.remarks ?? "",
        }
      : buildFreshForm()
  );

  const [sameAsPassenger, setSameAsPassenger] = useState(
    !editingTicket || editingTicket.payingName === editingTicket.customerName
  );
  const [showOptional, setShowOptional] = useState(Boolean(editingTicket));
  const [error, setError] = useState<string | null>(null);
  const [sessionCount, setSessionCount] = useState(0);

  // Auto-focus passenger name on mount
  useEffect(() => {
    if (!editingTicket) {
      const id = setTimeout(() => passengerInputRef.current?.focus(), 40);
      return () => clearTimeout(id);
    }
  }, [editingTicket]);

  // Top 6 popular routes with latest standard fare for 1-click fill
  const popularRoutes = useMemo(() => {
    const map = new Map<string, { from: string; to: string; rate: number; count: number; lastDate: string }>();
    for (const t of state.tickets) {
      if (!t.fromLocation || !t.toLocation) continue;
      const key = `${t.fromLocation.toLowerCase()}->${t.toLocation.toLowerCase()}`;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          from: t.fromLocation,
          to: t.toLocation,
          rate: t.rate,
          count: 1,
          lastDate: t.dateOfBooking,
        });
      } else {
        existing.count += 1;
        if (t.dateOfBooking >= existing.lastDate && t.rate > 0) {
          existing.rate = t.rate;
          existing.lastDate = t.dateOfBooking;
        }
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [state.tickets]);

  const suggestedNumber = generateSuggestedTicketNumber(
    state.tickets.map((t) => t.ticketNumber),
    selectedDate
  );

  const formSyncKey = editingTicket
    ? `edit:${editingTicket.id}:${editingTicket.updatedAt}`
    : `new:${selectedDate}:${defaultBankAccount?.id ?? ""}:${state.tickets.length}:${knownStaff.length}`;
  const [lastFormSyncKey, setLastFormSyncKey] = useState(formSyncKey);

  if (lastFormSyncKey !== formSyncKey) {
    setLastFormSyncKey(formSyncKey);
    if (editingTicket) {
      setForm({
        dateOfBooking: editingTicket.dateOfBooking,
        ticketNumber: editingTicket.ticketNumber,
        customerName: editingTicket.customerName,
        fromLocation: editingTicket.fromLocation,
        toLocation: editingTicket.toLocation,
        rate: editingTicket.rate,
        paidAmount: editingTicket.paidAmount,
        refundAmount: editingTicket.refundAmount || 0,
        whoBooked:
          editingTicket.whoBooked?.toLowerCase() === "admin"
            ? defaultStaffName
            : editingTicket.whoBooked,
        paymentStatus: editingTicket.paymentStatus,
        paymentMethod: editingTicket.paymentMethod,
        bankAccountId: editingTicket.bankAccountId || defaultBankAccount?.id || "",
        dateOfPayment: editingTicket.dateOfPayment,
        payingName: editingTicket.payingName,
        contactNumber: editingTicket.contactNumber,
        whoReceivedPayment:
          editingTicket.whoReceivedPayment?.toLowerCase() === "admin"
            ? defaultStaffName
            : editingTicket.whoReceivedPayment,
        remarks: editingTicket.remarks ?? "",
      });
      setSameAsPassenger(editingTicket.payingName === editingTicket.customerName);
      setShowOptional(true);
      setError(null);
    } else {
      setForm((prev) => ({
        ...prev,
        dateOfBooking: selectedDate,
        dateOfPayment: prev.paymentStatus === "Pending" ? "" : selectedDate,
        bankAccountId: prev.bankAccountId || defaultBankAccount?.id || "",
        whoBooked: prev.whoBooked || defaultStaffName,
        whoReceivedPayment:
          prev.paymentStatus === "Pending"
            ? ""
            : prev.whoReceivedPayment || defaultStaffName,
        ticketNumber:
          !prev.ticketNumber ||
          state.tickets.some((t) => t.ticketNumber === prev.ticketNumber)
            ? suggestedNumber
            : prev.ticketNumber,
      }));
    }
  }

  const isDuplicateNumber =
    form.ticketNumber.trim().length > 0 &&
    state.tickets.some(
      (t) =>
        t.ticketNumber === form.ticketNumber.trim() &&
        (!editingTicket || t.id !== editingTicket.id)
    );

  const isValidDigitLength =
    form.ticketNumber.trim().length === 0 ||
    TICKET_DIGITS_REGEX.test(form.ticketNumber.trim());

  const applyQuickRoute = (from: string, to: string, rate: number) => {
    setForm((prev) => ({
      ...prev,
      fromLocation: from,
      toLocation: to,
      rate,
      paidAmount:
        prev.paymentStatus === "Paid"
          ? rate
          : prev.paymentStatus === "Pending"
          ? 0
          : Math.min(rate, prev.paidAmount || Math.round(rate / 2)),
      refundAmount: prev.paymentStatus === "Refund" ? rate : prev.refundAmount,
    }));
  };

  const handleStatusChange = (status: PaymentStatus) => {
    setForm((prev) => ({
      ...prev,
      paymentStatus: status,
      paidAmount:
        status === "Paid"
          ? prev.rate
          : status === "Pending"
          ? 0
          : status === "Refund"
          ? prev.paidAmount
          : Math.min(
              prev.rate,
              prev.paidAmount > 0 && prev.paidAmount < prev.rate
                ? prev.paidAmount
                : Math.round(prev.rate / 2)
            ),
      refundAmount:
        status === "Refund"
          ? prev.refundAmount && prev.refundAmount > 0
            ? prev.refundAmount
            : prev.paidAmount > 0
            ? prev.paidAmount
            : prev.rate
          : 0,
      paymentMethod:
        status === "Pending"
          ? "None"
          : prev.paymentMethod === "None"
          ? "Cash"
          : prev.paymentMethod,
      dateOfPayment:
        status === "Pending" ? "" : prev.dateOfPayment || prev.dateOfBooking,
      whoReceivedPayment:
        status === "Pending" ? "" : prev.whoReceivedPayment || defaultStaffName,
    }));
  };

  const handleMethodChange = (method: PaymentMethod) => {
    let nextBankId = form.bankAccountId || defaultBankAccount?.id || "";
    if (method === "eSewa") {
      const esewaAcc = state.bankAccounts.find((b) => b.accountType === "eSewa");
      if (esewaAcc) nextBankId = esewaAcc.id;
    } else if (method === "Bank Transfer" || method === "QR Payment") {
      if (!nextBankId && defaultBankAccount) nextBankId = defaultBankAccount.id;
    }
    setForm((prev) => ({ ...prev, paymentMethod: method, bankAccountId: nextBankId }));
  };

  const handleRateChange = (val: string) => {
    const rate = Math.max(0, Number(val) || 0);
    setForm((prev) => ({
      ...prev,
      rate,
      paidAmount:
        prev.paymentStatus === "Paid"
          ? rate
          : prev.paymentStatus === "Pending"
          ? 0
          : Math.min(rate, prev.paidAmount),
      refundAmount: prev.paymentStatus === "Refund" ? rate : prev.refundAmount,
    }));
  };

  const handleCustomerNameChange = (name: string) => {
    setForm((prev) => ({
      ...prev,
      customerName: name,
      payingName: sameAsPassenger ? name : prev.payingName,
    }));
  };

  const handleSwapRoute = () => {
    setForm((prev) => ({
      ...prev,
      fromLocation: prev.toLocation,
      toLocation: prev.fromLocation,
    }));
  };

  const handleReset = () => {
    setError(null);
    if (editingTicket && onCancelEdit) {
      onCancelEdit();
      return;
    }
    setForm(buildFreshForm());
    setSameAsPassenger(true);
    passengerInputRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanNo = form.ticketNumber.trim();
    if (!TICKET_DIGITS_REGEX.test(cleanNo)) {
      setError("Ticket Number must be 6–15 digits.");
      return;
    }
    if (isDuplicateNumber) {
      setError(`Ticket #${cleanNo} already exists.`);
      return;
    }
    if (!form.customerName.trim()) {
      setError("Enter Passenger Name.");
      passengerInputRef.current?.focus();
      return;
    }
    if (!form.fromLocation.trim() || !form.toLocation.trim()) {
      setError("Select From and To locations.");
      return;
    }
    if (form.rate <= 0) {
      setError("Fare must be greater than Rs. 0.");
      return;
    }
    if (!form.whoBooked.trim() || form.whoBooked.trim().toLowerCase() === "admin") {
      setError("Select who booked the ticket.");
      return;
    }
    if (form.paymentStatus !== "Pending" && form.paymentMethod === "None") {
      setError("Select a payment method.");
      return;
    }
    if (
      form.paymentStatus === "Partially Paid" &&
      (form.paidAmount <= 0 || form.paidAmount >= form.rate)
    ) {
      setError("Partial amount must be between Rs. 1 and Fare.");
      return;
    }
    if (
      form.paymentStatus === "Refund" &&
      ((form.refundAmount ?? 0) <= 0 || (form.refundAmount ?? 0) > form.rate)
    ) {
      setError("Refund amount must be between Rs. 1 and Fare.");
      return;
    }
    if (
      form.paymentStatus !== "Pending" &&
      (!form.whoReceivedPayment.trim() ||
        form.whoReceivedPayment.trim().toLowerCase() === "admin")
    ) {
      setError("Select who received payment.");
      return;
    }

    const payload: AddTicketInput = {
      ...form,
      ticketNumber: cleanNo,
      customerName: form.customerName.trim(),
      payingName: (form.payingName || form.customerName).trim(),
      contactNumber: form.contactNumber.trim(),
      whoBooked: form.whoBooked.trim(),
      whoReceivedPayment:
        form.paymentStatus === "Pending" ? "" : form.whoReceivedPayment.trim(),
      refundAmount:
        form.paymentStatus === "Refund" ? form.refundAmount || form.rate : 0,
      bankAccountId:
        form.paymentStatus === "Pending" || form.paymentMethod === "Cash"
          ? undefined
          : form.bankAccountId || defaultBankAccount?.id,
    };

    // Remember staff & payment preferences for rapid next entry
    savePrefs({
      whoBooked: payload.whoBooked,
      whoReceivedPayment: payload.whoReceivedPayment || payload.whoBooked,
      paymentMethod: payload.paymentMethod,
      bankAccountId: payload.bankAccountId,
    });

    if (editingTicket) {
      const ok = await updateTicket(editingTicket.id, payload);
      if (ok) onSuccess?.(undefined, false);
    } else {
      const keepOpen = submitModeRef.current === "next";
      const created = await addTicket(payload);
      if (created) {
        setSessionCount((c) => c + 1);
        const nextNo = generateSuggestedTicketNumber(
          [created.ticketNumber, ...state.tickets.map((t) => t.ticketNumber)],
          selectedDate
        );
        setForm({
          ...buildFreshForm({
            from: payload.fromLocation,
            to: payload.toLocation,
            rate: payload.rate,
          }),
          ticketNumber: nextNo,
        });
        setSameAsPassenger(true);
        onSuccess?.(created, keepOpen);
        if (keepOpen) {
          setTimeout(() => passengerInputRef.current?.focus(), 40);
        }
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      submitModeRef.current = "next";
      e.currentTarget.requestSubmit();
    }
  };

  const effectivePaid =
    form.paymentStatus === "Paid"
      ? form.rate
      : form.paymentStatus === "Pending"
      ? 0
      : form.paidAmount;

  const effectiveRefund =
    form.paymentStatus === "Refund" ? form.refundAmount || form.rate : 0;

  const needsBankSelection =
    form.paymentStatus !== "Pending" &&
    form.paymentMethod !== "Cash" &&
    form.paymentMethod !== "None";

  const selectedBankName =
    state.bankAccounts.find((b) => b.id === form.bankAccountId)?.name ||
    defaultBankAccount?.name ||
    "Bank";

  return (
    <form onSubmit={handleSubmit} onKeyDown={handleKeyDown} className="stack-14">
      {error && (
        <div className="callout callout-danger" role="alert">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      )}

      {/* 1-Click Popular Route + Fare Chips */}
      {!editingTicket && popularRoutes.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              textTransform: "uppercase",
              color: "var(--text-muted)",
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <Zap size={12} color="#1a63e0" /> Quick Route:
          </span>
          {popularRoutes.map((r) => {
            const active =
              form.fromLocation.toLowerCase() === r.from.toLowerCase() &&
              form.toLocation.toLowerCase() === r.to.toLowerCase();
            return (
              <button
                key={`${r.from}-${r.to}`}
                type="button"
                className={`btn btn-xs ${active ? "btn-primary" : "btn-secondary"}`}
                onClick={() => applyQuickRoute(r.from, r.to, r.rate)}
              >
                {r.from} → {r.to} · {formatNPR(r.rate, false)}
              </button>
            );
          })}
        </div>
      )}

      {/* SECTION 1: PASSENGER & ROUTE */}
      <div className="form-section">
        <div className={compact ? "form-grid-2" : "form-grid-4"}>
          <div className="field">
            <label className="field-label" htmlFor="tkt-name">
              <span>
                Passenger <span className="field-req">*</span>
              </span>
            </label>
            <input
              ref={passengerInputRef}
              id="tkt-name"
              type="text"
              className="input"
              value={form.customerName}
              onChange={(e) => handleCustomerNameChange(e.target.value)}
              placeholder="Full name"
              required
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="tkt-contact">
              <span>Phone</span>
            </label>
            <input
              id="tkt-contact"
              type="tel"
              className="input mono"
              value={form.contactNumber}
              onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
              placeholder="98XXXXXXXX"
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="tkt-number">
              <span>
                Ticket No. <span className="field-req">*</span>
              </span>
              <button
                type="button"
                className="inline-add-link"
                onClick={() =>
                  setForm((p) => ({
                    ...p,
                    ticketNumber: generateSuggestedTicketNumber(
                      state.tickets.map((t) => t.ticketNumber),
                      p.dateOfBooking
                    ),
                  }))
                }
              >
                <Sparkles size={11} /> Auto
              </button>
            </label>
            <input
              id="tkt-number"
              type="text"
              inputMode="numeric"
              maxLength={15}
              className="input mono"
              aria-invalid={isDuplicateNumber || !isValidDigitLength}
              style={{
                borderColor:
                  isDuplicateNumber || !isValidDigitLength ? "#dc2626" : undefined,
              }}
              value={form.ticketNumber}
              onChange={(e) => {
                const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 15);
                setForm({ ...form, ticketNumber: digitsOnly });
              }}
              placeholder="6–15 digits"
              required
            />
            {isDuplicateNumber ? (
              <span className="field-helper" style={{ color: "var(--red-text)", fontWeight: 600 }}>
                Duplicate ticket number
              </span>
            ) : !isValidDigitLength ? (
              <span className="field-helper" style={{ color: "var(--red-text)" }}>
                6–15 digits ({form.ticketNumber.length})
              </span>
            ) : null}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="tkt-booking-date">
              <span>
                Date <span className="field-req">*</span>
              </span>
            </label>
            <DateInput
              id="tkt-booking-date"
              value={form.dateOfBooking}
              onChange={(val) =>
                val &&
                setForm((prev) => ({
                  ...prev,
                  dateOfBooking: val,
                  dateOfPayment:
                    prev.paymentStatus === "Pending"
                      ? ""
                      : prev.dateOfPayment === prev.dateOfBooking
                      ? val
                      : prev.dateOfPayment,
                }))
              }
              required
            />
          </div>
        </div>

        <div className="form-grid-3" style={{ marginTop: 12 }}>
          <LocationSelect
            id="tkt-from"
            label="From"
            value={form.fromLocation}
            onChange={(val) => setForm({ ...form, fromLocation: val })}
            placeholder="Departure..."
          />

          <LocationSelect
            id="tkt-to"
            label="To"
            value={form.toLocation}
            onChange={(val) => setForm({ ...form, toLocation: val })}
            placeholder="Destination..."
            onSwap={handleSwapRoute}
          />

          <div className="field">
            <label className="field-label" htmlFor="tkt-rate">
              <span>
                Fare (Rs.) <span className="field-req">*</span>
              </span>
            </label>
            <div className="input-prefix-wrap">
              <span className="input-prefix">Rs.</span>
              <input
                id="tkt-rate"
                type="number"
                min={1}
                className="input num"
                value={form.rate || ""}
                onChange={(e) => handleRateChange(e.target.value)}
                placeholder="0"
                required
              />
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: PAYMENT & STAFF */}
      <div className="form-section">
        <div className="form-grid-2" style={{ marginBottom: 12 }}>
          <div className="field">
            <span className="field-label">
              <span>
                Status <span className="field-req">*</span>
              </span>
            </span>
            <div className="segmented" role="radiogroup" aria-label="Payment Status">
              {STATUS_OPTIONS.map((opt) => {
                const isActive = form.paymentStatus === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    className={`segmented-btn ${isActive ? `active ${opt.activeClass}` : ""}`}
                    onClick={() => handleStatusChange(opt.value)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {form.paymentStatus !== "Pending" && (
            <div className="field">
              <span className="field-label">
                <span>
                  {form.paymentStatus === "Refund" ? "Refund Method" : "Method"}{" "}
                  <span className="field-req">*</span>
                </span>
              </span>
              <div className="segmented" role="radiogroup" aria-label="Payment Method">
                {METHOD_OPTIONS.map((opt) => {
                  const isActive = form.paymentMethod === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      className={`segmented-btn ${isActive ? "active blue" : ""}`}
                      onClick={() => handleMethodChange(opt.value)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className={compact ? "form-grid-2" : "form-grid-3"}>
          {needsBankSelection && (
            <div className="field">
              <label className="field-label" htmlFor="tkt-bank-account">
                <span>Account</span>
              </label>
              <select
                id="tkt-bank-account"
                className="select"
                value={form.bankAccountId || defaultBankAccount?.id || ""}
                onChange={(e) => setForm({ ...form, bankAccountId: e.target.value })}
              >
                {state.bankAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.accountType})
                  </option>
                ))}
              </select>
            </div>
          )}

          {form.paymentStatus === "Partially Paid" && (
            <div className="field">
              <label className="field-label" htmlFor="tkt-partial-paid">
                <span>
                  Paid Now <span className="field-req">*</span>
                </span>
              </label>
              <div className="input-prefix-wrap">
                <span className="input-prefix">Rs.</span>
                <input
                  id="tkt-partial-paid"
                  type="number"
                  min={1}
                  max={Math.max(1, form.rate - 1)}
                  className="input num"
                  value={form.paidAmount || ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      paidAmount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  required
                />
              </div>
            </div>
          )}

          {form.paymentStatus === "Refund" && (
            <div className="field">
              <label className="field-label" htmlFor="tkt-refund-amt">
                <span>
                  Refund (Rs.) <span className="field-req">*</span>
                </span>
              </label>
              <div className="input-prefix-wrap">
                <span className="input-prefix">Rs.</span>
                <input
                  id="tkt-refund-amt"
                  type="number"
                  min={1}
                  max={Math.max(1, form.rate)}
                  className="input num"
                  value={form.refundAmount || ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      refundAmount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  required
                />
              </div>
            </div>
          )}

          <StaffSelect
            id={compact ? "tkt-who-booked-c" : "tkt-who-booked"}
            label="Booked By"
            value={form.whoBooked}
            onChange={(val) =>
              setForm((prev) => ({
                ...prev,
                whoBooked: val,
                whoReceivedPayment:
                  prev.paymentStatus !== "Pending" && !prev.whoReceivedPayment
                    ? val
                    : prev.whoReceivedPayment,
              }))
            }
            required
            extraAllowedValue={editingTicket?.whoBooked}
          />

          {form.paymentStatus !== "Pending" && (
            <StaffSelect
              id={compact ? "tkt-who-received-c" : "tkt-who-received"}
              label={form.paymentStatus === "Refund" ? "Handled By" : "Received By"}
              value={form.whoReceivedPayment}
              onChange={(val) => setForm({ ...form, whoReceivedPayment: val })}
              required
              extraAllowedValue={editingTicket?.whoReceivedPayment}
            />
          )}
        </div>
      </div>

      {/* OPTIONAL DETAILS (Collapsed by default for 1-screen fast entry) */}
      <div>
        <button
          type="button"
          className="optional-toggle-btn"
          aria-expanded={showOptional}
          onClick={() => setShowOptional((v) => !v)}
        >
          {showOptional ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          <span>
            {showOptional
              ? "Hide optional fields"
              : "Optional: Payment Date, Paying Name, Remarks"}
          </span>
        </button>

        {showOptional && (
          <div className="form-section" style={{ marginTop: 10 }}>
            <div className="form-grid-3">
              <div className="field">
                <label className="field-label" htmlFor="tkt-payment-date">
                  <span>{form.paymentStatus === "Refund" ? "Refund Date" : "Payment Date"}</span>
                </label>
                <DateInput
                  id="tkt-payment-date"
                  value={form.dateOfPayment}
                  disabled={form.paymentStatus === "Pending"}
                  onChange={(val) => setForm({ ...form, dateOfPayment: val })}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="tkt-paying-name">
                  <span>Paying Name</span>
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 11,
                      fontWeight: 500,
                      color: "var(--text-secondary)",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={sameAsPassenger}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSameAsPassenger(checked);
                        if (checked) {
                          setForm((p) => ({ ...p, payingName: p.customerName }));
                        }
                      }}
                    />
                    Same
                  </label>
                </label>
                <input
                  id="tkt-paying-name"
                  type="text"
                  className="input"
                  value={form.payingName}
                  onChange={(e) => {
                    setSameAsPassenger(false);
                    setForm({ ...form, payingName: e.target.value });
                  }}
                  placeholder="Defaults to passenger"
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="tkt-remarks">
                  <span>Remarks</span>
                </label>
                <input
                  id="tkt-remarks"
                  type="text"
                  className="input"
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  placeholder="Seat / note"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Compact Live Ledger Impact + Actions */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          padding: "10px 14px",
          borderRadius: 11,
          background: "var(--bg-subtle)",
          border: "1px solid var(--border-light)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--text-secondary)" }}>
          <Info size={14} color="var(--brand-primary)" />
          {form.paymentStatus === "Refund" ? (
            <span>
              Refund <strong style={{ color: "var(--red-text)" }}>−{formatNPR(effectiveRefund)}</strong> ·{" "}
              {form.paymentMethod === "Cash" ? "Counter Cash" : selectedBankName}
            </span>
          ) : form.paymentStatus === "Pending" ? (
            <span>
              Due <strong style={{ color: "var(--amber-text)" }}>{formatNPR(form.rate)}</strong>
            </span>
          ) : (
            <span>
              <strong style={{ color: "var(--green-text)" }}>+{formatNPR(effectivePaid)}</strong> →{" "}
              {form.paymentMethod === "Cash" ? "Counter Cash" : selectedBankName}
              {form.paymentStatus === "Partially Paid" && (
                <> · Due {formatNPR(Math.max(0, form.rate - effectivePaid))}</>
              )}
            </span>
          )}
          {sessionCount > 0 && !editingTicket && (
            <span className="badge badge-green">
              <Check size={11} /> {sessionCount} saved
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleReset}
            disabled={isSaving}
          >
            <RotateCcw size={14} />
            {editingTicket ? "Cancel" : "Clear"}
          </button>

          {editingTicket ? (
            <button
              type="submit"
              id="save-ticket-btn"
              className="btn btn-primary btn-sm"
              disabled={isSaving || isDuplicateNumber || !isValidDigitLength}
            >
              <Save size={14} /> {isSaving ? "Saving..." : "Update Ticket"}
            </button>
          ) : (
            <>
              <button
                type="submit"
                className="btn btn-secondary btn-sm"
                disabled={isSaving || isDuplicateNumber || !isValidDigitLength}
                onClick={() => {
                  submitModeRef.current = "done";
                }}
              >
                <Save size={14} /> Save &amp; List
              </button>
              <button
                type="submit"
                id="save-ticket-btn"
                className={`btn btn-sm ${form.paymentStatus === "Refund" ? "btn-danger" : "btn-primary"}`}
                disabled={isSaving || isDuplicateNumber || !isValidDigitLength}
                onClick={() => {
                  submitModeRef.current = "next";
                }}
                title="Shortcut: Ctrl + Enter"
              >
                <Plus size={14} /> {isSaving ? "Saving..." : "Save & Next"}
              </button>
            </>
          )}
        </div>
      </div>
    </form>
  );
}
