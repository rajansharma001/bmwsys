"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  List,
  MapPin,
  MapPinPlus,
  PlusCircle,
  RotateCcw,
  Search,
  Ticket as TicketIcon,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import TicketForm from "@/components/TicketForm";
import BulkTicketEntry from "@/components/BulkTicketEntry";
import ReceiptModal from "@/components/ReceiptModal";
import StaffSelect from "@/components/StaffSelect";
import { exportToCSV, formatDDMMYYYY, formatNPR } from "@/lib/format";
import { PaymentMethod, PaymentStatus, Ticket } from "@/types";

function getInitialQueryParam(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("q") ?? "";
}

type TicketsTab = "entry" | "bulk" | "list" | "locations" | "staff";

function getInitialTabParam(): TicketsTab {
  if (typeof window === "undefined") return "entry";
  const params = new URLSearchParams(window.location.search);
  const tabParam = params.get("tab");
  if (
    tabParam === "bulk" ||
    tabParam === "locations" ||
    tabParam === "staff" ||
    tabParam === "list"
  ) {
    return tabParam;
  }
  return params.get("q") ? "list" : "entry";
}

export default function TicketsPage() {
  const {
    state,
    isSaving,
    selectedDate,
    knownStaff,
    defaultBankAccount,
    deleteTicket,
    refundTicket,
    addStaff,
    deleteStaff,
    addLocation,
    deleteLocation,
  } = useStore();

  const [query, setQuery] = useState<string>(getInitialQueryParam);
  const [activeTab, setActiveTab] = useState<TicketsTab>(getInitialTabParam);
  const [editingTicket, setEditingTicket] = useState<Ticket | null>(null);
  const [receiptTicket, setReceiptTicket] = useState<Ticket | null>(null);

  // Refund Modal state
  const [refundingTicket, setRefundingTicket] = useState<Ticket | null>(null);
  const [refundAmount, setRefundAmount] = useState<number>(0);
  const [refundMethod, setRefundMethod] =
    useState<Exclude<PaymentMethod, "None">>("Cash");
  const [refundBankId, setRefundBankId] = useState<string>("");
  const [refundDate, setRefundDate] = useState<string>(selectedDate);
  const [refundHandledBy, setRefundHandledBy] = useState<string>(knownStaff[0] || "");
  const [refundRemarks, setRefundRemarks] = useState<string>("");

  // Staff Directory form state
  const [staffName, setStaffName] = useState("");
  const [staffDesignation, setStaffDesignation] = useState("Booking Staff");
  const [staffPhone, setStaffPhone] = useState("");

  // Locations / Destinations form state
  const [locationName, setLocationName] = useState("");
  const [locationCode, setLocationCode] = useState("");

  // Filters
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "All">("All");
  const [methodFilter, setMethodFilter] = useState<PaymentMethod | "All">("All");
  const [dateFilter, setDateFilter] = useState("");

  const filteredTickets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...state.tickets]
      .filter((t) => {
        if (statusFilter !== "All" && t.paymentStatus !== statusFilter) return false;
        if (methodFilter !== "All" && t.paymentMethod !== methodFilter) return false;
        if (dateFilter && t.dateOfBooking !== dateFilter) return false;
        if (q) {
          const hay = [
            t.ticketNumber,
            t.customerName,
            t.payingName,
            t.fromLocation,
            t.toLocation,
            t.whoBooked,
            t.whoReceivedPayment,
            t.contactNumber,
            t.bankAccountName ?? "",
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          b.dateOfBooking.localeCompare(a.dateOfBooking) ||
          b.createdAt.localeCompare(a.createdAt)
      );
  }, [state.tickets, query, statusFilter, methodFilter, dateFilter]);

  const handleExportCSV = () => {
    exportToCSV(
      `ticket-sales-${selectedDate}.csv`,
      [
        "Date of Booking",
        "Ticket Number",
        "Passenger Name",
        "From",
        "To",
        "Rate (Rs.)",
        "Paid Amount (Rs.)",
        "Refund Amount (Rs.)",
        "Balance Due (Rs.)",
        "Who Booked",
        "Payment Status",
        "Payment Method",
        "Bank / Wallet",
        "Date of Payment",
        "Paying Name",
        "Contact Number",
        "Who Received Payment",
        "Remarks",
      ],
      filteredTickets.map((t) => [
        formatDDMMYYYY(t.dateOfBooking),
        t.ticketNumber,
        t.customerName,
        t.fromLocation,
        t.toLocation,
        t.rate,
        t.paidAmount,
        t.refundAmount || 0,
        t.paymentStatus === "Refund" ? 0 : Math.max(0, t.rate - t.paidAmount),
        t.whoBooked,
        t.paymentStatus,
        t.paymentMethod,
        t.bankAccountName ?? "",
        formatDDMMYYYY(t.dateOfPayment),
        t.payingName,
        t.contactNumber,
        t.whoReceivedPayment,
        t.remarks ?? "",
      ])
    );
  };

  const handleEdit = (ticket: Ticket) => {
    setEditingTicket(ticket);
    setActiveTab("entry");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openRefundModal = (ticket: Ticket) => {
    const refundable = Math.max(0, (ticket.paidAmount || ticket.rate) - (ticket.refundAmount || 0));
    setRefundingTicket(ticket);
    setRefundAmount(refundable > 0 ? refundable : ticket.rate);
    setRefundMethod(ticket.paymentMethod === "None" ? "Cash" : ticket.paymentMethod);
    setRefundBankId(ticket.bankAccountId || defaultBankAccount?.id || "");
    setRefundDate(selectedDate);
    setRefundHandledBy(knownStaff[0] || "");
    setRefundRemarks("");
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundingTicket || refundAmount <= 0 || !refundHandledBy.trim()) return;
    const ok = await refundTicket(refundingTicket.id, {
      amount: refundAmount,
      refundMethod,
      bankAccountId:
        refundMethod === "Cash" ? undefined : refundBankId || defaultBankAccount?.id,
      refundDate,
      handledBy: refundHandledBy.trim(),
      remarks: refundRemarks.trim() || undefined,
    });
    if (ok) setRefundingTicket(null);
  };

  const handleAddStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim()) return;
    const ok = await addStaff({
      name: staffName.trim(),
      designation: staffDesignation.trim() || "Booking Staff",
      phone: staffPhone.trim(),
    });
    if (ok) {
      setStaffName("");
      setStaffPhone("");
    }
  };

  const handleAddLocationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locationName.trim()) return;
    const ok = await addLocation({
      name: locationName.trim(),
      code: locationCode.trim().toUpperCase(),
    });
    if (ok) {
      setLocationName("");
      setLocationCode("");
    }
  };

  const handleDelete = (ticket: Ticket) => {
    if (
      window.confirm(
        `Delete ticket #${ticket.ticketNumber} (${ticket.customerName})? Linked auto-generated cash/bank vouchers will also be removed.`
      )
    ) {
      void deleteTicket(ticket.id);
    }
  };

  const totalValue = filteredTickets
    .filter((t) => t.paymentStatus !== "Refund")
    .reduce((s, t) => s + t.rate, 0);
  const totalCollected = filteredTickets.reduce((s, t) => s + t.paidAmount, 0);
  const totalRefunded = filteredTickets.reduce((s, t) => s + (t.refundAmount || 0), 0);

  return (
    <div>
      {/* Scenic Nepal Travel Hero Banner */}
      <section className="hero-banner">
        <Image
          src="/images/nepal-safari-banner.jpg"
          alt="Best Mid-West Tours & Travels Nepal landscape"
          width={960}
          height={400}
          priority
          className="hero-banner-img"
        />
        <div className="hero-banner-content">
          <h1 className="page-title" style={{ fontSize: 27 }}>
            Ticket Entry &amp; Management
          </h1>
          <p className="page-subtitle" style={{ maxWidth: 520 }}>
            Book tickets, manage <strong>From / To destinations</strong>, and maintain your{" "}
            <strong>staff directory</strong> in one place.
          </p>
          <div style={{ marginTop: 16 }}>
            <div className="tabs-bar" role="tablist" aria-label="Ticket management sections">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "entry"}
                className={`tab-btn ${activeTab === "entry" ? "active" : ""}`}
                onClick={() => setActiveTab("entry")}
              >
                <PlusCircle size={15} />
                {editingTicket ? `Editing #${editingTicket.ticketNumber}` : "New Ticket"}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "bulk"}
                className={`tab-btn ${activeTab === "bulk" ? "active" : ""}`}
                onClick={() => {
                  setEditingTicket(null);
                  setActiveTab("bulk");
                }}
              >
                <FileSpreadsheet size={15} />
                Bulk Excel Paste
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "list"}
                className={`tab-btn ${activeTab === "list" ? "active" : ""}`}
                onClick={() => setActiveTab("list")}
              >
                <List size={15} />
                Ticket List
                <span className="tab-count">{state.tickets.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "locations"}
                className={`tab-btn ${activeTab === "locations" ? "active" : ""}`}
                onClick={() => setActiveTab("locations")}
              >
                <MapPin size={15} />
                Destinations
                <span className="tab-count">{(state.locations || []).length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "staff"}
                className={`tab-btn ${activeTab === "staff" ? "active" : ""}`}
                onClick={() => setActiveTab("staff")}
              >
                <Users size={15} />
                Staff
                <span className="tab-count">{state.staff.length}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* TAB 1: TICKET ENTRY FORM */}
      {activeTab === "entry" && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge">
                <TicketIcon size={18} />
              </div>
              <div>
                <h2 className="card-title">
                  {editingTicket
                    ? `Edit Ticket — #${editingTicket.ticketNumber}`
                    : "New Ticket Entry"}
                </h2>
                <p className="card-subtitle">
                  Supports Paid, Pending, Partially Paid &amp; Refund · Staff dropdowns backed by MongoDB
                </p>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              {editingTicket && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingTicket(null)}
                >
                  New Ticket
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: "var(--brand-primary)" }}
                onClick={() => setActiveTab("list")}
              >
                View Ticket List ({state.tickets.length})
              </button>
            </div>
          </div>
          <div className="card-body">
            <TicketForm
              editingTicket={editingTicket}
              onSuccess={() => {
                setEditingTicket(null);
              }}
              onCancelEdit={() => setEditingTicket(null)}
            />
          </div>
        </section>
      )}

      {/* TAB 1B: BULK EXCEL COPY-PASTE ENTRY */}
      {activeTab === "bulk" && (
        <BulkTicketEntry
          onImportSuccess={() => {
            setActiveTab("list");
          }}
        />
      )}

      {/* TAB 2: TICKET LIST & BOOKING HISTORY */}
      {activeTab === "list" && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge navy">
                <List size={18} />
              </div>
              <div>
                <h2 className="card-title">Ticket List &amp; Booking History</h2>
                <p className="card-subtitle">
                  Showing {filteredTickets.length} of {state.tickets.length} tickets · Active Sales{" "}
                  <strong>{formatNPR(totalValue)}</strong> · Collected{" "}
                  <strong style={{ color: "var(--green-text)" }}>{formatNPR(totalCollected)}</strong>
                  {totalRefunded > 0 && (
                    <>
                      {" "}
                      · Refunded{" "}
                      <strong style={{ color: "var(--red-text)" }}>
                        {formatNPR(totalRefunded)}
                      </strong>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="page-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setEditingTicket(null);
                  setActiveTab("entry");
                }}
              >
                <PlusCircle size={14} /> New Ticket
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCSV}>
                <Download size={14} /> Export CSV
              </button>
            </div>
          </div>

          {/* Filter Controls */}
          <div
            style={{
              padding: "14px 22px",
              borderBottom: "1px solid var(--border-light)",
              background: "var(--bg-subtle)",
            }}
          >
            <div className="filter-bar">
              <div className="search-input-wrap">
                <Search size={15} className="search-input-icon" />
                <input
                  type="text"
                  className="input"
                  placeholder="Search ticket no., passenger, route, staff, phone..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              <select
                className="select"
                style={{ width: "auto", minWidth: 150 }}
                aria-label="Filter by payment status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as PaymentStatus | "All")}
              >
                <option value="All">All Statuses</option>
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
                <option value="Partially Paid">Partially Paid</option>
                <option value="Refund">Refund</option>
              </select>

              <select
                className="select"
                style={{ width: "auto", minWidth: 145 }}
                aria-label="Filter by payment method"
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value as PaymentMethod | "All")}
              >
                <option value="All">All Methods</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="QR Payment">QR Payment</option>
                <option value="eSewa">eSewa</option>
                <option value="None">Unpaid</option>
              </select>

              <input
                type="date"
                className="input"
                style={{ width: "auto" }}
                aria-label="Filter by booking date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
              />

              {(query || statusFilter !== "All" || methodFilter !== "All" || dateFilter) && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setQuery("");
                    setStatusFilter("All");
                    setMethodFilter("All");
                    setDateFilter("");
                  }}
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          <div className="table-wrap">
            {filteredTickets.length === 0 ? (
              <div className="empty-state">
                <TicketIcon size={32} opacity={0.4} />
                <div className="empty-state-title">No tickets found</div>
                <p style={{ margin: "4px 0 14px", fontSize: 13 }}>
                  Click &ldquo;New Ticket&rdquo; to enter your first booking.
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setActiveTab("entry")}
                >
                  <PlusCircle size={14} /> Open Ticket Entry
                </button>
              </div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ticket No.</th>
                    <th>Passenger &amp; Contact</th>
                    <th>Route (From – To)</th>
                    <th>Booking Date</th>
                    <th>Staff (Booked / Payer / Rcvd)</th>
                    <th>Status</th>
                    <th>Method &amp; Account</th>
                    <th className="num">Rate / Paid / Refund</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTickets.map((t) => {
                    const due =
                      t.paymentStatus === "Refund" ? 0 : Math.max(0, t.rate - t.paidAmount);
                    return (
                      <tr key={t.id}>
                        <td>
                          <span className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)" }}>
                            #{t.ticketNumber}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{t.customerName}</div>
                          <div className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                            {t.contactNumber || "—"}
                          </div>
                        </td>
                        <td style={{ fontWeight: 500, whiteSpace: "nowrap" }}>
                          {t.fromLocation} – {t.toLocation}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>{formatDDMMYYYY(t.dateOfBooking)}</td>
                        <td>
                          <div style={{ fontSize: 12 }}>
                            <span style={{ color: "var(--text-muted)" }}>Booked:</span>{" "}
                            <strong>{t.whoBooked}</strong>
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                            Payer: {t.payingName || t.customerName} · Rcvd:{" "}
                            <strong>{t.whoReceivedPayment || "—"}</strong>
                          </div>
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
                          {t.dateOfPayment && (
                            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>
                              {t.paymentStatus === "Refund" ? "Refunded" : "Paid"}{" "}
                              {formatDDMMYYYY(t.refundDate || t.dateOfPayment)}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className="badge badge-neutral">
                            {t.paymentMethod === "None" ? "—" : t.paymentMethod}
                          </span>
                          {t.bankAccountName && (
                            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>
                              {t.bankAccountName}
                            </div>
                          )}
                        </td>
                        <td className="num">
                          <div style={{ fontWeight: 700 }}>{formatNPR(t.rate)}</div>
                          {t.paymentStatus === "Refund" ? (
                            <div style={{ fontSize: 11.5, color: "var(--red-text)", fontWeight: 700 }}>
                              Refunded {formatNPR(t.refundAmount || t.rate)}
                            </div>
                          ) : due > 0 ? (
                            <div style={{ fontSize: 11.5, color: "var(--amber-text)", fontWeight: 600 }}>
                              Due {formatNPR(due)}
                            </div>
                          ) : null}
                        </td>
                        <td>
                          <div style={{ display: "flex", justifyContent: "flex-end", gap: 5 }}>
                            <button
                              type="button"
                              className="action-icon-btn view"
                              title="View & Print Receipt"
                              onClick={() => setReceiptTicket(t)}
                            >
                              <Eye size={14} />
                            </button>
                            {t.paymentStatus !== "Refund" && t.paidAmount > 0 && (
                              <button
                                type="button"
                                className="action-icon-btn pay"
                                title="Issue Refund"
                                onClick={() => openRefundModal(t)}
                              >
                                <RotateCcw size={14} />
                              </button>
                            )}
                            <button
                              type="button"
                              className="action-icon-btn edit"
                              title="Edit Ticket"
                              onClick={() => handleEdit(t)}
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              className="action-icon-btn delete"
                              title="Delete Ticket"
                              onClick={() => handleDelete(t)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: DESTINATIONS / LOCATIONS DIRECTORY (FROM / TO DROPDOWNS) */}
      {activeTab === "locations" && (
        <div className="two-col-grid">
          <section className="card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <MapPinPlus size={18} />
                </div>
                <div>
                  <h2 className="card-title">Add Destination / Location</h2>
                  <p className="card-subtitle">
                    Add departure and arrival cities for the From &amp; To dropdowns
                  </p>
                </div>
              </div>
            </div>
            <div className="card-body">
              <form onSubmit={handleAddLocationSubmit} className="stack-14">
                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="loc-name">
                      <span>
                        City / Location Name <span className="field-req">*</span>
                      </span>
                    </label>
                    <input
                      id="loc-name"
                      type="text"
                      className="input"
                      placeholder="Enter city or destination name"
                      value={locationName}
                      onChange={(e) => setLocationName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="loc-code">
                      <span>Short Code (Optional)</span>
                    </label>
                    <input
                      id="loc-code"
                      type="text"
                      maxLength={10}
                      className="input mono"
                      placeholder="Optional short code"
                      value={locationCode}
                      onChange={(e) => setLocationCode(e.target.value.toUpperCase())}
                    />
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button
                    type="submit"
                    id="add-location-submit-btn"
                    className="btn btn-primary"
                    disabled={isSaving}
                  >
                    <MapPinPlus size={15} /> Add Location
                  </button>
                </div>
              </form>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  Saved Destinations ({(state.locations || []).length})
                </h2>
                <p className="card-subtitle">
                  All locations below appear in From (Departure) &amp; To (Destination) dropdowns
                </p>
              </div>
            </div>
            <div className="table-wrap">
              {(state.locations || []).length === 0 ? (
                <div className="empty-state">
                  <MapPin size={30} opacity={0.4} />
                  <div className="empty-state-title">No destinations added yet</div>
                  <p style={{ margin: 0, fontSize: 13 }}>
                    Add your departure and destination cities on the left to populate all From / To
                    dropdowns.
                  </p>
                </div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Location Name</th>
                      <th>Code</th>
                      <th style={{ textAlign: "right" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(state.locations || []).map((loc) => (
                      <tr key={loc.id}>
                        <td style={{ fontWeight: 700 }}>{loc.name}</td>
                        <td>
                          {loc.code ? (
                            <span className="badge badge-blue mono">{loc.code}</span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <button
                            type="button"
                            className="action-icon-btn delete"
                            title="Remove location from dropdowns"
                            aria-label={`Remove ${loc.name}`}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Remove "${loc.name}" from From / To location dropdowns?`
                                )
                              ) {
                                void deleteLocation(loc.id);
                              }
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: STAFF DIRECTORY (MULTIPLE STAFF FOR DROPDOWNS) */}
      {activeTab === "staff" && (
        <div className="two-col-grid">
          <section className="card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <UserPlus size={18} />
                </div>
                <div>
                  <h2 className="card-title">Add Staff Member</h2>
                  <p className="card-subtitle">
                    Add multiple staff names for Who Booked &amp; Who Received Payment dropdown menus
                  </p>
                </div>
              </div>
            </div>
            <div className="card-body">
              <form onSubmit={handleAddStaffSubmit} className="stack-14">
                <div className="field">
                  <label className="field-label" htmlFor="stf-name">
                    <span>
                      Staff Full Name <span className="field-req">*</span>
                    </span>
                  </label>
                  <input
                    id="stf-name"
                    type="text"
                    className="input"
                    placeholder="e.g. Sita Sharma"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="stf-desig">
                      <span>Designation / Role</span>
                    </label>
                    <input
                      id="stf-desig"
                      type="text"
                      className="input"
                      placeholder="Booking Staff / Cashier"
                      value={staffDesignation}
                      onChange={(e) => setStaffDesignation(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="stf-phone">
                      <span>Phone Number</span>
                    </label>
                    <input
                      id="stf-phone"
                      type="tel"
                      className="input mono"
                      placeholder="98XXXXXXXX"
                      value={staffPhone}
                      onChange={(e) => setStaffPhone(e.target.value)}
                    />
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button type="submit" id="add-staff-submit-btn" className="btn btn-primary" disabled={isSaving}>
                    <UserPlus size={15} /> Add Staff to Dropdowns
                  </button>
                </div>
              </form>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Staff Directory ({state.staff.length})</h2>
                <p className="card-subtitle">
                  All staff below appear in the Who Booked &amp; Who Received Payment select menus
                </p>
              </div>
            </div>
            <div className="table-wrap">
              {state.staff.length === 0 ? (
                <div className="empty-state">
                  <Users size={30} opacity={0.4} />
                  <div className="empty-state-title">No staff added yet</div>
                  <p style={{ margin: 0, fontSize: 13 }}>
                    Add your booking staff and cashiers on the left to populate all dropdown menus.
                  </p>
                </div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Staff Name</th>
                      <th>Designation</th>
                      <th>Phone</th>
                      <th style={{ textAlign: "right" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.staff.map((s) => (
                      <tr key={s.id}>
                        <td style={{ fontWeight: 700 }}>{s.name}</td>
                        <td>{s.designation}</td>
                        <td className="mono">{s.phone || "—"}</td>
                        <td style={{ textAlign: "right" }}>
                          <button
                            type="button"
                            className="action-icon-btn delete"
                            title="Remove staff from dropdown"
                            onClick={() => {
                              if (window.confirm(`Remove "${s.name}" from staff dropdowns?`)) {
                                void deleteStaff(s.id);
                              }
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Refund Processing Modal */}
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
                  {refundingTicket.customerName} ({refundingTicket.fromLocation} –{" "}
                  {refundingTicket.toLocation}) · Paid:{" "}
                  <strong>{formatNPR(refundingTicket.paidAmount)}</strong>
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setRefundingTicket(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleRefundSubmit}>
              <div className="modal-body stack-14">
                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="ref-amt">
                      <span>
                        Refund Amount (Rs.) <span className="field-req">*</span>
                      </span>
                    </label>
                    <input
                      id="ref-amt"
                      type="number"
                      min={1}
                      max={Math.max(refundingTicket.paidAmount, refundingTicket.rate)}
                      className="input num"
                      value={refundAmount || ""}
                      onChange={(e) => setRefundAmount(Math.max(0, Number(e.target.value) || 0))}
                      required
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="ref-method">
                      <span>
                        Refund Method <span className="field-req">*</span>
                      </span>
                    </label>
                    <select
                      id="ref-method"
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
                    <label className="field-label" htmlFor="ref-bank">
                      <span>Refund From (Bank / eSewa Account)</span>
                    </label>
                    <select
                      id="ref-bank"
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
                    <label className="field-label" htmlFor="ref-date">
                      <span>
                        Refund Date <span className="field-req">*</span>
                      </span>
                    </label>
                    <input
                      id="ref-date"
                      type="date"
                      className="input"
                      value={refundDate}
                      onChange={(e) => setRefundDate(e.target.value)}
                      required
                    />
                  </div>
                  <StaffSelect
                    id="ref-staff"
                    label="Handled By (Staff)"
                    value={refundHandledBy}
                    onChange={setRefundHandledBy}
                    required
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="ref-remarks">
                    <span>Refund Reason / Remarks</span>
                  </label>
                  <input
                    id="ref-remarks"
                    type="text"
                    className="input"
                    placeholder="e.g. Trip cancelled by customer"
                    value={refundRemarks}
                    onChange={(e) => setRefundRemarks(e.target.value)}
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
                  <RotateCcw size={15} /> Confirm Refund ({formatNPR(refundAmount)})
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
