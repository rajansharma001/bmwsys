"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Info,
  RotateCcw,
  Save,
  Sparkles,
} from "lucide-react";
import { AddTicketInput, useStore } from "@/context/StoreContext";
import { formatNPR, generateSuggestedTicketNumber } from "@/lib/format";
import { PaymentMethod, PaymentStatus, Ticket } from "@/types";
import StaffSelect from "@/components/StaffSelect";
import LocationSelect from "@/components/LocationSelect";

interface TicketFormProps {
  compact?: boolean;
  editingTicket?: Ticket | null;
  onSuccess?: (ticket?: Ticket) => void;
  onCancelEdit?: () => void;
}

const TICKET_DIGITS_REGEX = /^\d{6,15}$/;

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
    knownLocations,
    knownStaff,
    defaultBankAccount,
    addTicket,
    updateTicket,
  } = useStore();

  const defaultStaffName = knownStaff[0] || "";

  const buildFreshForm = (): AddTicketInput => ({
    dateOfBooking: selectedDate,
    ticketNumber: generateSuggestedTicketNumber(
      state.tickets.map((t) => t.ticketNumber),
      selectedDate
    ),
    customerName: "",
    fromLocation: "",
    toLocation: "",
    rate: 0,
    paidAmount: 0,
    refundAmount: 0,
    whoBooked: defaultStaffName,
    paymentStatus: "Paid",
    paymentMethod: "Cash",
    bankAccountId: defaultBankAccount?.id ?? "",
    dateOfPayment: selectedDate,
    payingName: "",
    contactNumber: "",
    whoReceivedPayment: defaultStaffName,
    remarks: "",
  });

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
  const [showOptional, setShowOptional] = useState(!compact || Boolean(editingTicket));
  const [error, setError] = useState<string | null>(null);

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
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanNo = form.ticketNumber.trim();
    if (!TICKET_DIGITS_REGEX.test(cleanNo)) {
      setError("Ticket Number must be 6 to 15 digits (numbers only).");
      return;
    }
    if (isDuplicateNumber) {
      setError(`Ticket Number "${cleanNo}" already exists. Please use a unique number.`);
      return;
    }
    if (!form.customerName.trim()) {
      setError("Please enter the Passenger Name.");
      return;
    }
    if (!form.fromLocation.trim() || !form.toLocation.trim()) {
      setError('Please select both "From" and "To" locations (or click "+ Add" to create one).');
      return;
    }
    if (form.rate <= 0) {
      setError("Ticket Rate must be greater than Rs. 0.");
      return;
    }
    if (!form.whoBooked.trim() || form.whoBooked.trim().toLowerCase() === "admin") {
      setError('Please select a staff member for "Who Booked" (or click "+ Add Staff").');
      return;
    }
    if (form.paymentStatus !== "Pending" && form.paymentMethod === "None") {
      setError("Please select a Payment / Refund Method.");
      return;
    }
    if (
      form.paymentStatus === "Partially Paid" &&
      (form.paidAmount <= 0 || form.paidAmount >= form.rate)
    ) {
      setError("For Partially Paid tickets, Amount Paid Now must be more than 0 and less than Rate.");
      return;
    }
    if (
      form.paymentStatus === "Refund" &&
      ((form.refundAmount ?? 0) <= 0 || (form.refundAmount ?? 0) > form.rate)
    ) {
      setError("For Refund tickets, Refund Amount must be more than 0 and up to Ticket Rate.");
      return;
    }
    if (
      form.paymentStatus !== "Pending" &&
      (!form.whoReceivedPayment.trim() ||
        form.whoReceivedPayment.trim().toLowerCase() === "admin")
    ) {
      setError(
        form.paymentStatus === "Refund"
          ? 'Please select who handled the refund (or click "+ Add Staff").'
          : 'Please select who received the payment (or click "+ Add Staff").'
      );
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

    if (editingTicket) {
      const ok = await updateTicket(editingTicket.id, payload);
      if (ok) onSuccess?.();
    } else {
      const created = await addTicket(payload);
      if (created) {
        setForm({
          ...buildFreshForm(),
          ticketNumber: generateSuggestedTicketNumber(
            [created.ticketNumber, ...state.tickets.map((t) => t.ticketNumber)],
            selectedDate
          ),
        });
        setSameAsPassenger(true);
        onSuccess?.(created);
      }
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
    "Muktinath Bikas Bank Ltd.";

  const needsSetupTip = knownLocations.length === 0 || knownStaff.length === 0;

  return (
    <form onSubmit={handleSubmit} className="stack-16">
      {error && (
        <div className="callout callout-danger" role="alert">
          <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      )}

      {needsSetupTip && !editingTicket && (
        <div className="callout callout-info" role="status">
          <Info size={17} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            <strong>Quick Tip:</strong> Use <strong>+ Add</strong> next to From / To to save your
            route destinations and <strong>+ Add Staff</strong> next to staff dropdowns to add your
            team members.
          </span>
        </div>
      )}

      {/* SECTION 1: PASSENGER & ROUTE */}
      <div className="form-section">
        <div className="form-section-title">1. Passenger &amp; Route</div>

        <div className={compact ? "form-grid-2" : "form-grid-4"}>
          <div className="field">
            <label className="field-label" htmlFor="tkt-name">
              <span>
                Passenger Name <span className="field-req">*</span>
              </span>
            </label>
            <input
              id="tkt-name"
              type="text"
              className="input"
              value={form.customerName}
              onChange={(e) => handleCustomerNameChange(e.target.value)}
              placeholder="Full name of passenger"
              required
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="tkt-contact">
              <span>Phone Number</span>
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
                <Sparkles size={12} /> Auto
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
                Already used — enter a unique ticket number.
              </span>
            ) : !isValidDigitLength ? (
              <span className="field-helper" style={{ color: "var(--red-text)" }}>
                Must be 6–15 digits ({form.ticketNumber.length} entered)
              </span>
            ) : null}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="tkt-booking-date">
              <span>
                Booking Date <span className="field-req">*</span>
              </span>
            </label>
            <input
              id="tkt-booking-date"
              type="date"
              className="input"
              value={form.dateOfBooking}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  dateOfBooking: e.target.value,
                  dateOfPayment:
                    prev.paymentStatus === "Pending"
                      ? ""
                      : prev.dateOfPayment === prev.dateOfBooking
                      ? e.target.value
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
            label="From (Departure)"
            value={form.fromLocation}
            onChange={(val) => setForm({ ...form, fromLocation: val })}
            placeholder="Choose departure city..."
          />

          <LocationSelect
            id="tkt-to"
            label="To (Destination)"
            value={form.toLocation}
            onChange={(val) => setForm({ ...form, toLocation: val })}
            placeholder="Choose destination city..."
            onSwap={handleSwapRoute}
          />

          <div className="field">
            <label className="field-label" htmlFor="tkt-rate">
              <span>
                Ticket Fare (Rs.) <span className="field-req">*</span>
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
        <div className="form-section-title">2. Payment &amp; Staff</div>

        <div className="field" style={{ marginBottom: 12 }}>
          <span className="field-label">
            <span>
              Payment Status <span className="field-req">*</span>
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

        <div className={compact ? "form-grid-2" : "form-grid-3"}>
          {form.paymentStatus !== "Pending" && (
            <div className="field">
              <label className="field-label" htmlFor="tkt-payment-method">
                <span>
                  {form.paymentStatus === "Refund" ? "Refund Method" : "Payment Method"}{" "}
                  <span className="field-req">*</span>
                </span>
              </label>
              <select
                id="tkt-payment-method"
                className="select"
                value={form.paymentMethod}
                onChange={(e) => handleMethodChange(e.target.value as PaymentMethod)}
              >
                <option value="Cash">Cash (Office Counter)</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="QR Payment">QR Payment</option>
                <option value="eSewa">eSewa / Wallet</option>
              </select>
            </div>
          )}

          {needsBankSelection && (
            <div className="field">
              <label className="field-label" htmlFor="tkt-bank-account">
                <span>
                  {form.paymentStatus === "Refund" ? "Refund From Account" : "Deposit To Account"}
                </span>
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
                  Amount Paid Now <span className="field-req">*</span>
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
                  Refund Amount <span className="field-req">*</span>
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
            label="Who Booked"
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
              label={
                form.paymentStatus === "Refund"
                  ? "Refund Handled By"
                  : "Who Received Payment"
              }
              value={form.whoReceivedPayment}
              onChange={(val) => setForm({ ...form, whoReceivedPayment: val })}
              required
              extraAllowedValue={editingTicket?.whoReceivedPayment}
            />
          )}
        </div>
      </div>

      {/* SECTION 3: OPTIONAL DETAILS (Collapsible on Dashboard for simplicity!) */}
      <div>
        {compact && (
          <button
            type="button"
            className="optional-toggle-btn"
            aria-expanded={showOptional}
            onClick={() => setShowOptional((v) => !v)}
          >
            {showOptional ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            <span>
              {showOptional
                ? "Hide optional details"
                : "More options (Paying Name, Payment Date, Remarks)"}
            </span>
          </button>
        )}

        {showOptional && (
          <div className="form-section" style={{ marginTop: compact ? 10 : 0 }}>
            <div className="form-section-title">3. Additional Details (Optional)</div>
            <div className="form-grid-3">
              <div className="field">
                <label className="field-label" htmlFor="tkt-payment-date">
                  <span>
                    {form.paymentStatus === "Refund" ? "Refund Date" : "Payment Date"}
                  </span>
                </label>
                <input
                  id="tkt-payment-date"
                  type="date"
                  className="input"
                  value={form.dateOfPayment}
                  disabled={form.paymentStatus === "Pending"}
                  onChange={(e) => setForm({ ...form, dateOfPayment: e.target.value })}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="tkt-paying-name">
                  <span>Paying Name</span>
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      fontSize: 11.5,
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
                    Same as passenger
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
                  placeholder="Defaults to passenger name"
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="tkt-remarks">
                  <span>Remarks / Seat Note</span>
                </label>
                <input
                  id="tkt-remarks"
                  type="text"
                  className="input"
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  placeholder="Seat no., trip note, or refund reason"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Accounting Summary */}
      <div
        className={`callout ${
          form.paymentStatus === "Refund"
            ? "callout-danger"
            : form.paymentStatus === "Pending"
            ? "callout-warning"
            : form.paymentMethod === "Cash"
            ? "callout-success"
            : "callout-info"
        }`}
        aria-live="polite"
      >
        <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          {form.paymentStatus === "Refund" ? (
            <>
              <strong>Refund Entry:</strong> Records{" "}
              <strong>−{formatNPR(effectiveRefund)}</strong> from{" "}
              <strong>
                {form.paymentMethod === "Cash" ? "Office Cash" : selectedBankName}
              </strong>
              .
            </>
          ) : form.paymentStatus === "Pending" ? (
            <>
              <strong>Pending Due:</strong> Saves ticket #{form.ticketNumber || "—"} with{" "}
              <strong>{formatNPR(form.rate)}</strong> to be collected later.
            </>
          ) : (
            <>
              <strong>Auto-Ledger:</strong> Adds{" "}
              <strong>+{formatNPR(effectivePaid)}</strong> to{" "}
              <strong>
                {form.paymentMethod === "Cash"
                  ? "Office Cash"
                  : `${selectedBankName} (${form.paymentMethod})`}
              </strong>
              {form.paymentStatus === "Partially Paid" && (
                <>
                  {" "}
                  · Remaining due:{" "}
                  <strong>{formatNPR(Math.max(0, form.rate - effectivePaid))}</strong>
                </>
              )}
              .
            </>
          )}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          paddingTop: 2,
        }}
      >
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleReset}
          disabled={isSaving}
        >
          <RotateCcw size={15} />
          {editingTicket ? "Cancel Edit" : "Clear"}
        </button>

        <button
          type="submit"
          id="save-ticket-btn"
          className={`btn ${form.paymentStatus === "Refund" ? "btn-danger" : "btn-primary"}`}
          disabled={isSaving || isDuplicateNumber || !isValidDigitLength}
        >
          <Save size={15} />
          {isSaving
            ? "Saving..."
            : editingTicket
            ? "Update Ticket"
            : form.paymentStatus === "Refund"
            ? "Save Refund Ticket"
            : "Save Ticket"}
        </button>
      </div>
    </form>
  );
}
