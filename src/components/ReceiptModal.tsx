"use client";

import React, { useEffect } from "react";
import Image from "next/image";
import { Printer, X, CheckCircle2, Clock } from "lucide-react";
import { Ticket } from "@/types";
import { useStore } from "@/context/StoreContext";
import { formatNPR } from "@/lib/format";

interface ReceiptModalProps {
  ticket: Ticket | null;
  onClose: () => void;
}

export default function ReceiptModal({ ticket, onClose }: ReceiptModalProps) {
  const { state, formatDisplayDate, formatRoute } = useStore();

  useEffect(() => {
    if (!ticket) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ticket, onClose]);

  if (!ticket) return null;

  const balanceDue = Math.max(0, ticket.rate - ticket.paidAmount);

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Ticket and payment receipt"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal-card">
        <div className="modal-header no-print">
          <div>
            <h2 className="card-title">Ticket &amp; Payment Receipt</h2>
            <p className="card-subtitle">Printable customer voucher · {ticket.ticketNumber}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close receipt">
            <X size={17} />
          </button>
        </div>

        <div className="modal-body">
          <div className="receipt-sheet">
            <div className="receipt-header">
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
                <Image
                  src="/images/bmw-logo.jpg"
                  alt="Best Mid West Tours & Travel Pvt. Ltd. logo"
                  width={96}
                  height={72}
                  style={{ height: 58, width: "auto", objectFit: "contain" }}
                />
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "var(--brand-navy)" }}>
                {state.settings.companyName}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                {state.settings.address || state.settings.companyTagline}
                {state.settings.phone ? ` · ${state.settings.phone}` : ""}
                {state.settings.panNumber ? ` · PAN: ${state.settings.panNumber}` : ""}
              </div>
              <div style={{ marginTop: 10, display: "flex", justifyContent: "center", gap: 10, alignItems: "center" }}>
                <span className="mono" style={{ fontWeight: 700, fontSize: 14, color: "var(--brand-primary)" }}>
                  {ticket.ticketNumber}
                </span>
                <span
                  className={`badge ${
                    ticket.paymentStatus === "Paid"
                      ? "badge-paid"
                      : ticket.paymentStatus === "Pending"
                      ? "badge-pending"
                      : ticket.paymentStatus === "Refund"
                      ? "badge-red"
                      : "badge-partial"
                  }`}
                >
                  {ticket.paymentStatus === "Paid" ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                  {ticket.paymentStatus}
                </span>
              </div>
            </div>

            <div className="receipt-grid" style={{ marginBottom: 18 }}>
              <div className="receipt-kv">
                <span className="receipt-k">Passenger Name</span>
                <span className="receipt-v">{ticket.customerName}</span>
              </div>
              <div className="receipt-kv">
                <span className="receipt-k">Contact Number</span>
                <span className="receipt-v mono">{ticket.contactNumber || "—"}</span>
              </div>
              <div className="receipt-kv">
                <span className="receipt-k">Travel Route (From – To)</span>
                <span className="receipt-v mono" title={`${ticket.fromLocation} – ${ticket.toLocation}`}>
                  {formatRoute(ticket.fromLocation, ticket.toLocation)}
                </span>
              </div>
              <div className="receipt-kv">
                <span className="receipt-k">Booking Date</span>
                <span className="receipt-v">{formatDisplayDate(ticket.dateOfBooking)}</span>
              </div>
              <div className="receipt-kv">
                <span className="receipt-k">Who Booked</span>
                <span className="receipt-v">{ticket.whoBooked}</span>
              </div>
              <div className="receipt-kv">
                <span className="receipt-k">Paying Name</span>
                <span className="receipt-v">{ticket.payingName || ticket.customerName}</span>
              </div>
              <div className="receipt-kv">
                <span className="receipt-k">Payment / Refund Method</span>
                <span className="receipt-v">
                  {ticket.paymentMethod === "None" ? "Unpaid" : ticket.paymentMethod}
                  {ticket.bankAccountName ? ` (${ticket.bankAccountName})` : ""}
                </span>
              </div>
              <div className="receipt-kv">
                <span className="receipt-k">
                  {ticket.paymentStatus === "Refund" ? "Date of Refund" : "Date of Payment"}
                </span>
                <span className="receipt-v">
                  {formatDisplayDate(ticket.refundDate || ticket.dateOfPayment)}
                </span>
              </div>
              <div className="receipt-kv">
                <span className="receipt-k">
                  {ticket.paymentStatus === "Refund" ? "Refund Handled By" : "Who Received Payment"}
                </span>
                <span className="receipt-v">{ticket.whoReceivedPayment || "—"}</span>
              </div>
              <div className="receipt-kv">
                <span className="receipt-k">Remarks</span>
                <span className="receipt-v">{ticket.remarks || "—"}</span>
              </div>
            </div>

            <div className="formula-box">
              <div className="formula-row">
                <span>Ticket Rate</span>
                <span className="num" style={{ fontWeight: 700 }}>{formatNPR(ticket.rate)}</span>
              </div>
              <div className="formula-row">
                <span>Amount Paid</span>
                <span className="num" style={{ fontWeight: 700, color: "var(--green-text)" }}>
                  {formatNPR(ticket.paidAmount)}
                </span>
              </div>
              {ticket.paymentStatus === "Refund" && (
                <div className="formula-row">
                  <span>Refund Amount Issued</span>
                  <span className="num" style={{ fontWeight: 700, color: "var(--red-text)" }}>
                    −{formatNPR(ticket.refundAmount || ticket.rate)}
                  </span>
                </div>
              )}
              <div className="formula-row formula-total">
                <span>{ticket.paymentStatus === "Refund" ? "Status" : "Balance Due"}</span>
                <span
                  className="num"
                  style={{
                    color:
                      ticket.paymentStatus === "Refund"
                        ? "var(--red-text)"
                        : balanceDue > 0
                        ? "var(--amber-text)"
                        : "var(--green-text)",
                  }}
                >
                  {ticket.paymentStatus === "Refund" ? "REFUNDED" : formatNPR(balanceDue)}
                </span>
              </div>
            </div>

            <div style={{ marginTop: 16, fontSize: 11.5, color: "var(--text-muted)", textAlign: "center" }}>
              Thank you for traveling with {state.settings.companyName}. Please carry this receipt during boarding.
            </div>
          </div>
        </div>

        <div className="modal-footer no-print">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={15} />
            Print Receipt
          </button>
        </div>
      </div>
    </div>
  );
}
