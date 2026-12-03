"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  HandCoins,
  Landmark,
  QrCode,
  RotateCcw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import ReceiptModal from "@/components/ReceiptModal";
import StaffSelect from "@/components/StaffSelect";
import { formatDDMMYYYY, formatNPR } from "@/lib/format";
import { PaymentMethod, Ticket } from "@/types";

type PaymentTab = "all" | "paid" | "pending" | "partial" | "refund" | "history";

export default function PaymentsPage() {
  const {
    state,
    isSaving,
    selectedDate,
    knownStaff,
    defaultBankAccount,
    recordTicketPayment,
    refundTicket,
  } = useStore();

  const [tab, setTab] = useState<PaymentTab>("all");
  const [query, setQuery] = useState("");
  const [receiptTicket, setReceiptTicket] = useState<Ticket | null>(null);

  // Collect Payment Modal
  const [collectingTicket, setCollectingTicket] = useState<Ticket | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMethod, setPayMethod] = useState<Exclude<PaymentMethod, "None">>("Cash");
  const [payBankId, setPayBankId] = useState<string>("");
  const [payDate, setPayDate] = useState<string>(selectedDate);
  const [payingName, setPayingName] = useState<string>("");
  const [whoReceived, setWhoReceived] = useState<string>(knownStaff[0] || "");
  const [payRef, setPayRef] = useState<string>("");
  const [payRemarks, setPayRemarks] = useState<string>("");

  // Refund Modal
  const [refundingTicket, setRefundingTicket] = useState<Ticket | null>(null);
  const [refundAmt, setRefundAmt] = useState<number>(0);
  const [refundMethod, setRefundMethod] = useState<Exclude<PaymentMethod, "None">>("Cash");
  const [refundBankId, setRefundBankId] = useState<string>("");
  const [refundDate, setRefundDate] = useState<string>(selectedDate);
  const [refundHandledBy, setRefundHandledBy] = useState<string>(knownStaff[0] || "");
  const [refundNote, setRefundNote] = useState<string>("");

  const openCollectModal = (ticket: Ticket) => {
    const due = Math.max(0, ticket.rate - ticket.paidAmount);
    setCollectingTicket(ticket);
    setPayAmount(due);
    setPayMethod("Cash");
    setPayBankId(defaultBankAccount?.id || "");
    setPayDate(selectedDate);
    setPayingName(ticket.payingName || ticket.customerName);
    setWhoReceived(knownStaff[0] || "");
    setPayRef("");
    setPayRemarks("");
  };

  const openRefundModal = (ticket: Ticket) => {
    const refundable = Math.max(0, (ticket.paidAmount || ticket.rate) - (ticket.refundAmount || 0));
    setRefundingTicket(ticket);
    setRefundAmt(refundable > 0 ? refundable : ticket.rate);
    setRefundMethod(ticket.paymentMethod === "None" ? "Cash" : ticket.paymentMethod);
    setRefundBankId(ticket.bankAccountId || defaultBankAccount?.id || "");
    setRefundDate(selectedDate);
    setRefundHandledBy(knownStaff[0] || "");
    setRefundNote("");
  };

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectingTicket || payAmount <= 0 || !whoReceived.trim()) return;
    const ok = await recordTicketPayment(collectingTicket.id, {
      amount: payAmount,
      paymentMethod: payMethod,
      bankAccountId: payMethod === "Cash" ? undefined : payBankId || defaultBankAccount?.id,
      dateOfPayment: payDate,
      payingName: payingName.trim() || collectingTicket.customerName,
      whoReceivedPayment: whoReceived.trim(),
      referenceNo: payRef.trim() || undefined,
      remarks: payRemarks.trim() || undefined,
    });
    if (ok) setCollectingTicket(null);
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundingTicket || refundAmt <= 0 || !refundHandledBy.trim()) return;
    const ok = await refundTicket(refundingTicket.id, {
      amount: refundAmt,
      refundMethod,
      bankAccountId:
        refundMethod === "Cash" ? undefined : refundBankId || defaultBankAccount?.id,
      refundDate,
      handledBy: refundHandledBy.trim(),
      remarks: refundNote.trim() || undefined,
    });
    if (ok) setRefundingTicket(null);
  };

  const summary = useMemo(() => {
    let totalCollected = 0;
    let totalRefunded = 0;
    let pendingDue = 0;
    let partialDue = 0;
    let cashCollected = 0;
    let bankCollected = 0;
    let digitalCollected = 0;

    for (const t of state.tickets) {
      totalCollected += t.paidAmount;
      totalRefunded += t.refundAmount || 0;
      const due = t.paymentStatus === "Refund" ? 0 : Math.max(0, t.rate - t.paidAmount);
      if (t.paymentStatus === "Pending") pendingDue += due;
      if (t.paymentStatus === "Partially Paid") partialDue += due;
    }

    for (const tx of state.transactions) {
      if (tx.category !== "Ticket Payment") continue;
      if (tx.paymentMethod === "Cash") cashCollected += tx.amount;
      else if (tx.paymentMethod === "Bank Transfer") bankCollected += tx.amount;
      else digitalCollected += tx.amount;
    }

    return {
      totalCollected,
      totalRefunded,
      pendingDue,
      partialDue,
      cashCollected,
      bankCollected,
      digitalCollected,
      paidCount: state.tickets.filter((t) => t.paymentStatus === "Paid").length,
      pendingCount: state.tickets.filter((t) => t.paymentStatus === "Pending").length,
      partialCount: state.tickets.filter((t) => t.paymentStatus === "Partially Paid").length,
      refundCount: state.tickets.filter((t) => t.paymentStatus === "Refund").length,
    };
  }, [state.tickets, state.transactions]);

  const filteredTickets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.tickets
      .filter((t) => {
        if (tab === "paid" && t.paymentStatus !== "Paid") return false;
        if (tab === "pending" && t.paymentStatus !== "Pending") return false;
        if (tab === "partial" && t.paymentStatus !== "Partially Paid") return false;
        if (tab === "refund" && t.paymentStatus !== "Refund") return false;
        if (q) {
          const hay = `${t.ticketNumber} ${t.customerName} ${t.payingName} ${t.whoReceivedPayment} ${t.contactNumber} ${t.bankAccountName ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.dateOfBooking.localeCompare(a.dateOfBooking));
  }, [state.tickets, tab, query]);

  const paymentHistory = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.transactions
      .filter(
        (tx) =>
          tx.category === "Ticket Payment" || tx.category === "Customer Refund"
      )
      .filter((tx) => {
        if (!q) return true;
        return `${tx.voucherNo} ${tx.referenceNo ?? ""} ${tx.personName} ${tx.recordedBy} ${tx.bankAccountName ?? ""} ${tx.remarks}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [state.transactions, query]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Payment &amp; Refund Management</h1>
          <p className="page-subtitle">
            Track Paid, Pending, Partial, and Refunded tickets — post collections &amp; refunds cleanly to Cash, Muktinath Bank, or eSewa
          </p>
        </div>
      </div>

      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-icon green">
            <CheckCircle2 size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Total Collections</div>
            <div className="kpi-value">{formatNPR(summary.totalCollected)}</div>
            <div className="kpi-meta">{summary.paidCount} paid · {summary.refundCount} refunded</div>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon amber">
            <Clock size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Pending Receivables</div>
            <div className="kpi-value">{formatNPR(summary.pendingDue + summary.partialDue)}</div>
            <div className="kpi-meta">
              {summary.pendingCount} pending · {summary.partialCount} partial
            </div>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon red">
            <RotateCcw size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Total Refunds Issued</div>
            <div className="kpi-value">{formatNPR(summary.totalRefunded)}</div>
            <div className="kpi-meta">{summary.refundCount} refunded ticket(s)</div>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon blue">
            <QrCode size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Cash vs Bank / eSewa</div>
            <div className="kpi-value">
              {formatNPR(summary.cashCollected + summary.bankCollected + summary.digitalCollected)}
            </div>
            <div className="kpi-meta">
              Cash {formatNPR(summary.cashCollected)} · Bank/QR/eSewa{" "}
              {formatNPR(summary.bankCollected + summary.digitalCollected)}
            </div>
          </div>
        </div>
      </section>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 14,
          marginBottom: 16,
          flexWrap: "wrap",
        }}
      >
        <div className="tabs-bar" role="tablist">
          <button type="button" className={`tab-btn ${tab === "all" ? "active" : ""}`} onClick={() => setTab("all")}>
            All <span className="tab-count">{state.tickets.length}</span>
          </button>
          <button type="button" className={`tab-btn ${tab === "paid" ? "active" : ""}`} onClick={() => setTab("paid")}>
            Paid <span className="tab-count">{summary.paidCount}</span>
          </button>
          <button type="button" className={`tab-btn ${tab === "pending" ? "active" : ""}`} onClick={() => setTab("pending")}>
            Pending <span className="tab-count">{summary.pendingCount}</span>
          </button>
          <button type="button" className={`tab-btn ${tab === "partial" ? "active" : ""}`} onClick={() => setTab("partial")}>
            Partially Paid <span className="tab-count">{summary.partialCount}</span>
          </button>
          <button type="button" className={`tab-btn ${tab === "refund" ? "active" : ""}`} onClick={() => setTab("refund")}>
            Refund <span className="tab-count">{summary.refundCount}</span>
          </button>
          <button type="button" className={`tab-btn ${tab === "history" ? "active" : ""}`} onClick={() => setTab("history")}>
            Payment Ledger <span className="tab-count">{paymentHistory.length}</span>
          </button>
        </div>

        <div className="search-input-wrap" style={{ flex: "1 1 240px", maxWidth: 360 }}>
          <Search size={15} className="search-input-icon" />
          <input
            type="text"
            className="input"
            placeholder="Search ticket no., payer, bank..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <section className="card">
        <div className="table-wrap">
          {tab === "history" ? (
            paymentHistory.length === 0 ? (
              <div className="empty-state">
                <Wallet size={30} opacity={0.4} />
                <div className="empty-state-title">No payment or refund entries yet</div>
              </div>
            ) : (
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Vch No.</th>
                    <th>Ticket / Ref</th>
                    <th>Person</th>
                    <th>Account &amp; Type</th>
                    <th>Staff</th>
                    <th>Particulars</th>
                    <th className="num">Dr. In / Cr. Refund</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentHistory.map((tx) => {
                    const isRefund = tx.category === "Customer Refund";
                    return (
                      <tr key={tx.id}>
                        <td style={{ whiteSpace: "nowrap" }}>{formatDDMMYYYY(tx.date)}</td>
                        <td className="mono" style={{ fontSize: 12 }}>{tx.voucherNo}</td>
                        <td className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)" }}>
                          #{tx.referenceNo || "—"}
                        </td>
                        <td style={{ fontWeight: 600 }}>{tx.personName}</td>
                        <td>
                          <span className={`badge ${isRefund ? "badge-red" : tx.ledger === "Cash" ? "badge-green" : "badge-blue"}`}>
                            {isRefund ? "Refund" : tx.ledger === "Cash" ? "Cash Counter" : tx.bankAccountName || tx.paymentMethod}
                          </span>
                        </td>
                        <td>{tx.recordedBy}</td>
                        <td style={{ color: "var(--text-secondary)", maxWidth: 280 }}>{tx.remarks}</td>
                        <td className={isRefund ? "ledger-cr" : "ledger-dr"}>
                          {isRefund ? "−" : "+"}
                          {formatNPR(tx.amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ticket No.</th>
                  <th>Passenger &amp; Payer</th>
                  <th>Route</th>
                  <th>Status</th>
                  <th>Method &amp; Account</th>
                  <th className="num">Rate</th>
                  <th className="num">Paid</th>
                  <th className="num">Due / Refund</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTickets.length === 0 ? (
                  <tr>
                    <td colSpan={9}>
                      <div className="empty-state">
                        <CreditCard size={30} opacity={0.4} />
                        <div className="empty-state-title">No payment records in this tab</div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredTickets.map((t) => {
                    const due = t.paymentStatus === "Refund" ? 0 : Math.max(0, t.rate - t.paidAmount);
                    return (
                      <tr key={t.id}>
                        <td>
                          <div className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)" }}>
                            #{t.ticketNumber}
                          </div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {formatDDMMYYYY(t.dateOfBooking)}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{t.customerName}</div>
                          <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                            Payer: {t.payingName || t.customerName}
                          </div>
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {t.fromLocation} – {t.toLocation}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              t.paymentStatus === "Paid"
                                ? "badge-paid"
                                : t.paymentStatus === "Pending"
                                ? "badge-pending"
                                : t.paymentStatus === "Refund"
                                ? "badge-red"
                                : "badge-partial"
                            }`}
                          >
                            {t.paymentStatus === "Paid" ? (
                              <CheckCircle2 size={12} />
                            ) : t.paymentStatus === "Pending" ? (
                              <Clock size={12} />
                            ) : t.paymentStatus === "Refund" ? (
                              <RotateCcw size={12} />
                            ) : (
                              <AlertCircle size={12} />
                            )}
                            {t.paymentStatus}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, fontSize: 12.5 }}>
                            {t.paymentMethod === "None" ? "Unpaid" : t.paymentMethod}
                            {t.bankAccountName ? ` · ${t.bankAccountName}` : ""}
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                            Staff: {t.whoReceivedPayment || "—"}
                          </div>
                        </td>
                        <td className="num" style={{ fontWeight: 600 }}>{formatNPR(t.rate)}</td>
                        <td className="num" style={{ fontWeight: 700, color: "var(--green-text)" }}>
                          {formatNPR(t.paidAmount)}
                        </td>
                        <td
                          className="num"
                          style={{
                            fontWeight: 700,
                            color:
                              t.paymentStatus === "Refund"
                                ? "var(--red-text)"
                                : due > 0
                                ? "var(--amber-text)"
                                : "var(--text-muted)",
                          }}
                        >
                          {t.paymentStatus === "Refund"
                            ? `Ref ${formatNPR(t.refundAmount || t.rate)}`
                            : due > 0
                            ? formatNPR(due)
                            : "—"}
                        </td>
                        <td>
                          <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                            {due > 0 && (
                              <button
                                type="button"
                                className="btn btn-primary btn-xs"
                                onClick={() => openCollectModal(t)}
                              >
                                <HandCoins size={13} /> Collect
                              </button>
                            )}
                            {t.paymentStatus !== "Refund" && t.paidAmount > 0 && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-xs"
                                style={{ color: "var(--red-text)" }}
                                onClick={() => openRefundModal(t)}
                              >
                                <RotateCcw size={12} /> Refund
                              </button>
                            )}
                            <button
                              type="button"
                              className="action-icon-btn view"
                              title="View Receipt"
                              onClick={() => setReceiptTicket(t)}
                            >
                              <Eye size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Collect Payment Modal */}
      {collectingTicket && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setCollectingTicket(null)}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 className="card-title">
                  Record Payment — #{collectingTicket.ticketNumber}
                </h2>
                <p className="card-subtitle">
                  {collectingTicket.customerName} ({collectingTicket.fromLocation} –{" "}
                  {collectingTicket.toLocation}) · Due:{" "}
                  <strong>
                    {formatNPR(Math.max(0, collectingTicket.rate - collectingTicket.paidAmount))}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setCollectingTicket(null)}
              >
                <X size={17} />
              </button>
            </div>

            <form onSubmit={handleCollectSubmit}>
              <div className="modal-body stack-14">
                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="collect-amount">
                      <span>
                        Amount Received Now (Rs.) <span className="field-req">*</span>
                      </span>
                    </label>
                    <input
                      id="collect-amount"
                      type="number"
                      min={1}
                      max={Math.max(1, collectingTicket.rate - collectingTicket.paidAmount)}
                      className="input num"
                      value={payAmount || ""}
                      onChange={(e) => setPayAmount(Math.max(0, Number(e.target.value) || 0))}
                      required
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="collect-method">
                      <span>
                        Payment Method <span className="field-req">*</span>
                      </span>
                    </label>
                    <select
                      id="collect-method"
                      className="select"
                      value={payMethod}
                      onChange={(e) => {
                        const next = e.target.value as Exclude<PaymentMethod, "None">;
                        setPayMethod(next);
                        if (next === "eSewa") {
                          const esewa = state.bankAccounts.find((b) => b.accountType === "eSewa");
                          if (esewa) setPayBankId(esewa.id);
                        }
                      }}
                    >
                      <option value="Cash">Cash (Office Counter)</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="QR Payment">QR Payment</option>
                      <option value="eSewa">eSewa / Wallet</option>
                    </select>
                  </div>
                </div>

                {payMethod !== "Cash" && (
                  <div className="field">
                    <label className="field-label" htmlFor="collect-bank">
                      <span>
                        Deposit To (Bank / eSewa) <span className="field-req">*</span>
                      </span>
                    </label>
                    <select
                      id="collect-bank"
                      className="select"
                      value={payBankId || defaultBankAccount?.id || ""}
                      onChange={(e) => setPayBankId(e.target.value)}
                    >
                      {state.bankAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({acc.accountType})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="collect-date">
                      <span>
                        Date of Payment <span className="field-req">*</span>
                      </span>
                    </label>
                    <input
                      id="collect-date"
                      type="date"
                      className="input"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="collect-ref">
                      <span>Reference / Voucher No.</span>
                    </label>
                    <input
                      id="collect-ref"
                      type="text"
                      className="input mono"
                      placeholder="Optional Bank / eSewa Ref"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="collect-payer">
                      <span>
                        Paying Name <span className="field-req">*</span>
                      </span>
                    </label>
                    <input
                      id="collect-payer"
                      type="text"
                      className="input"
                      value={payingName}
                      onChange={(e) => setPayingName(e.target.value)}
                      required
                    />
                  </div>
                  <StaffSelect
                    id="collect-receiver"
                    label="Who Received Payment"
                    value={whoReceived}
                    onChange={setWhoReceived}
                    required
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="collect-remarks">
                    <span>Remarks</span>
                  </label>
                  <input
                    id="collect-remarks"
                    type="text"
                    className="input"
                    placeholder="e.g. Balance settled before boarding"
                    value={payRemarks}
                    onChange={(e) => setPayRemarks(e.target.value)}
                  />
                </div>

                <div className="callout callout-info">
                  <Landmark size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>
                    Posts ONLY the newly collected <strong>{formatNPR(payAmount)}</strong> to{" "}
                    <strong>
                      {payMethod === "Cash"
                        ? "Office Cash Ledger"
                        : state.bankAccounts.find((b) => b.id === payBankId)?.name ||
                          defaultBankAccount?.name ||
                          "Bank Ledger"}
                    </strong>{" "}
                    — zero double-counting.
                  </span>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setCollectingTicket(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSaving}>
                  <CheckCircle2 size={15} /> Confirm ({formatNPR(payAmount)})
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Refund Modal */}
      {refundingTicket && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setRefundingTicket(null)}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 className="card-title">
                  Process Refund — #{refundingTicket.ticketNumber}
                </h2>
                <p className="card-subtitle">
                  {refundingTicket.customerName} · Paid:{" "}
                  <strong>{formatNPR(refundingTicket.paidAmount)}</strong>
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setRefundingTicket(null)}
              >
                <X size={17} />
              </button>
            </div>
            <form onSubmit={handleRefundSubmit}>
              <div className="modal-body stack-14">
                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="pay-ref-amt">
                      <span>
                        Refund Amount (Rs.) <span className="field-req">*</span>
                      </span>
                    </label>
                    <input
                      id="pay-ref-amt"
                      type="number"
                      min={1}
                      max={Math.max(refundingTicket.paidAmount, refundingTicket.rate)}
                      className="input num"
                      value={refundAmt || ""}
                      onChange={(e) => setRefundAmt(Math.max(0, Number(e.target.value) || 0))}
                      required
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="pay-ref-method">
                      <span>
                        Refund Method <span className="field-req">*</span>
                      </span>
                    </label>
                    <select
                      id="pay-ref-method"
                      className="select"
                      value={refundMethod}
                      onChange={(e) =>
                        setRefundMethod(e.target.value as Exclude<PaymentMethod, "None">)
                      }
                    >
                      <option value="Cash">Cash (Office Counter)</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="QR Payment">QR Payment</option>
                      <option value="eSewa">eSewa / Wallet</option>
                    </select>
                  </div>
                </div>

                {refundMethod !== "Cash" && (
                  <div className="field">
                    <label className="field-label" htmlFor="pay-ref-bank">
                      <span>Refund From (Bank / eSewa)</span>
                    </label>
                    <select
                      id="pay-ref-bank"
                      className="select"
                      value={refundBankId || defaultBankAccount?.id || ""}
                      onChange={(e) => setRefundBankId(e.target.value)}
                    >
                      {state.bankAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({acc.accountType})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="pay-ref-date">
                      <span>
                        Refund Date <span className="field-req">*</span>
                      </span>
                    </label>
                    <input
                      id="pay-ref-date"
                      type="date"
                      className="input"
                      value={refundDate}
                      onChange={(e) => setRefundDate(e.target.value)}
                      required
                    />
                  </div>
                  <StaffSelect
                    id="pay-ref-staff"
                    label="Handled By (Staff)"
                    value={refundHandledBy}
                    onChange={setRefundHandledBy}
                    required
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="pay-ref-note">
                    <span>Reason / Remarks</span>
                  </label>
                  <input
                    id="pay-ref-note"
                    type="text"
                    className="input"
                    placeholder="e.g. Booking cancelled"
                    value={refundNote}
                    onChange={(e) => setRefundNote(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setRefundingTicket(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-danger" disabled={isSaving}>
                  <RotateCcw size={15} /> Confirm Refund ({formatNPR(refundAmt)})
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ReceiptModal ticket={receiptTicket} onClose={() => setReceiptTicket(null)} />
    </div>
  );
}
