"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Banknote,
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
import TablePagination from "@/components/TablePagination";
import DateInput from "@/components/DateInput";
import { exportToCSV, formatBankInitials, formatDDMMYYYY, formatNameInitials, formatNPR } from "@/lib/format";
import { LocationItem, PaymentMethod, PaymentStatus, StaffMember, Ticket } from "@/types";

function getInitialQueryParam(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("q") ?? "";
}

type TicketsTab = "bulk" | "list" | "locations" | "staff";

function getInitialEntryParam(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("tab") === "entry";
}

function getInitialTabParam(): TicketsTab {
  if (typeof window === "undefined") return "list";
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
  return "list";
}

export default function TicketsPage() {
  const {
    state,
    isSaving,
    selectedDate,
    formatDisplayDate,
    formatRoute,
    knownStaff,
    defaultBankAccount,
    deleteTicket,
    refundTicket,
    addStaff,
    updateStaff,
    deleteStaff,
    addLocation,
    updateLocation,
    deleteLocation,
    confirmAction,
  } = useStore();

  const [query, setQuery] = useState<string>(getInitialQueryParam);
  const [activeTab, setActiveTab] = useState<TicketsTab>(getInitialTabParam);
  const [entryModalOpen, setEntryModalOpen] = useState<boolean>(getInitialEntryParam);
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
  const [addStaffModalOpen, setAddStaffModalOpen] = useState(false);
  const [staffName, setStaffName] = useState("");
  const [staffDesignation, setStaffDesignation] = useState("Booking Staff");
  const [staffPhone, setStaffPhone] = useState("");
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [editStaffName, setEditStaffName] = useState("");
  const [editStaffDesig, setEditStaffDesig] = useState("");
  const [editStaffPhone, setEditStaffPhone] = useState("");

  // Locations / Destinations form state
  const [addLocationModalOpen, setAddLocationModalOpen] = useState(false);
  const [locationName, setLocationName] = useState("");
  const [locationCode, setLocationCode] = useState("");
  const [editingLocation, setEditingLocation] = useState<LocationItem | null>(null);
  const [editLocName, setEditLocName] = useState("");
  const [editLocCode, setEditLocCode] = useState("");

  // Filters & Sorting / Pagination (defaults to Today / selectedDate unless arriving via deep search ?q=)
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "All">("All");
  const [methodFilter, setMethodFilter] = useState<PaymentMethod | "All">("All");
  const [dateFilter, setDateFilter] = useState<string>(() =>
    getInitialQueryParam() ? "" : selectedDate
  );
  const [syncedTopDate, setSyncedTopDate] = useState<string>(selectedDate);
  const [sortBy, setSortBy] = useState<"date" | "rate" | "ticket">("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  if (syncedTopDate !== selectedDate) {
    setSyncedTopDate(selectedDate);
    setDateFilter(selectedDate);
    setPage(1);
  }

  const toggleSort = (col: "date" | "rate" | "ticket") => {
    if (sortBy === col) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(col);
      setSortDir("desc");
    }
    setPage(1);
  };

  const filteredTickets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const dir = sortDir === "asc" ? 1 : -1;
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
            formatRoute(t.fromLocation, t.toLocation),
            t.whoBooked,
            t.whoReceivedPayment,
            t.contactNumber,
            t.bankAccountName ?? "",
            formatBankInitials(t.bankAccountName),
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "rate") return (a.rate - b.rate) * dir;
        if (sortBy === "ticket") return a.ticketNumber.localeCompare(b.ticketNumber) * dir;
        return (
          (a.dateOfBooking.localeCompare(b.dateOfBooking) ||
            a.createdAt.localeCompare(b.createdAt)) * dir
        );
      });
  }, [state.tickets, query, statusFilter, methodFilter, dateFilter, sortBy, sortDir, formatRoute]);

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
  };

  const openEditLocation = (loc: LocationItem) => {
    setEditingLocation(loc);
    setEditLocName(loc.name);
    setEditLocCode(loc.code || "");
  };

  const handleEditLocationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLocation || !editLocName.trim()) return;
    const ok = await updateLocation(editingLocation.id, {
      name: editLocName.trim(),
      code: editLocCode.trim().toUpperCase(),
    });
    if (ok) setEditingLocation(null);
  };

  const openEditStaff = (s: StaffMember) => {
    setEditingStaff(s);
    setEditStaffName(s.name);
    setEditStaffDesig(s.designation || "");
    setEditStaffPhone(s.phone || "");
  };

  const handleEditStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff || !editStaffName.trim()) return;
    const ok = await updateStaff(editingStaff.id, {
      name: editStaffName.trim(),
      designation: editStaffDesig.trim() || "Booking Staff",
      phone: editStaffPhone.trim(),
    });
    if (ok) setEditingStaff(null);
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
      setStaffDesignation("Booking Staff");
      setStaffPhone("");
      setAddStaffModalOpen(false);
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
      setAddLocationModalOpen(false);
    }
  };

  const handleDelete = async (ticket: Ticket) => {
    const ok = await confirmAction({
      title: `Delete Ticket #${ticket.ticketNumber}?`,
      message: `Remove booking for ${ticket.customerName} and its linked cash/bank vouchers?`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (ok) void deleteTicket(ticket.id);
  };

  const totalValue = filteredTickets
    .filter((t) => t.paymentStatus !== "Refund")
    .reduce((s, t) => s + t.rate, 0);
  const totalCollected = filteredTickets.reduce((s, t) => s + t.paidAmount, 0);
  const totalRefunded = filteredTickets.reduce((s, t) => s + (t.refundAmount || 0), 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Tickets</h1>
        </div>
        <div className="page-actions">
          <a href="/api/reports/export" className="btn btn-secondary btn-sm">
            <FileSpreadsheet size={14} /> Excel
          </a>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCSV}>
            <Download size={14} /> CSV
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setEditingTicket(null);
              setEntryModalOpen(true);
            }}
          >
            <PlusCircle size={14} /> New Ticket
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <section className="kpi-grid" aria-label="Ticket metrics">
        <div className="kpi-card">
          <div className="kpi-icon blue">
            <TicketIcon size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Tickets</div>
            <div className="kpi-value">{filteredTickets.length}</div>
            <div className="kpi-meta">{state.tickets.length} total</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon teal">
            <Banknote size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Active Sales</div>
            <div className="kpi-value">{formatNPR(totalValue)}</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon green">
            <CheckCircle2 size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Collected</div>
            <div className="kpi-value">{formatNPR(totalCollected)}</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon red">
            <RotateCcw size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Refunded</div>
            <div className="kpi-value">{formatNPR(totalRefunded)}</div>
          </div>
        </div>
      </section>

      <div style={{ marginBottom: 18 }}>
        <div className="tabs-bar" role="tablist" aria-label="Ticket sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "list"}
            className={`tab-btn ${activeTab === "list" ? "active" : ""}`}
            onClick={() => setActiveTab("list")}
          >
            <List size={15} />
            Tickets
            <span className="tab-count">{state.tickets.length}</span>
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
            Bulk Paste
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "locations"}
            className={`tab-btn ${activeTab === "locations" ? "active" : ""}`}
            onClick={() => setActiveTab("locations")}
          >
            <MapPin size={15} />
            Routes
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
                <List size={17} />
              </div>
              <h2 className="card-title">Tickets ({filteredTickets.length})</h2>
            </div>
          </div>

          {/* Filter Controls */}
          <div className="filter-strip">
            <div className="filter-bar">
              <div className="search-input-wrap">
                <Search size={15} className="search-input-icon" />
                <input
                  type="text"
                  className="input"
                  placeholder="Search tickets..."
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

              <DateInput
                style={{ width: "auto" }}
                ariaLabel="Filter by booking date"
                value={dateFilter}
                allowClear
                onChange={(val) => {
                  setDateFilter(val);
                  setPage(1);
                }}
              />

              <div className="dash-mini-tabs" role="tablist" aria-label="Ticket date scope">
                <button
                  type="button"
                  role="tab"
                  aria-selected={dateFilter === selectedDate}
                  className={`dash-mini-tab ${dateFilter === selectedDate ? "active" : ""}`}
                  onClick={() => {
                    setDateFilter(selectedDate);
                    setPage(1);
                  }}
                >
                  {formatDisplayDate(selectedDate)}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={dateFilter === ""}
                  className={`dash-mini-tab ${dateFilter === "" ? "active" : ""}`}
                  onClick={() => {
                    setDateFilter("");
                    setPage(1);
                  }}
                >
                  All Dates
                </button>
              </div>

              {(query || statusFilter !== "All" || methodFilter !== "All" || (dateFilter && dateFilter !== selectedDate)) && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setQuery("");
                    setStatusFilter("All");
                    setMethodFilter("All");
                    setDateFilter(selectedDate);
                    setPage(1);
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
                <div className="empty-state-title" style={{ marginBottom: 12 }}>No tickets found</div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setEditingTicket(null);
                    setEntryModalOpen(true);
                  }}
                >
                  <PlusCircle size={14} /> New Ticket
                </button>
              </div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ cursor: "pointer" }} onClick={() => toggleSort("ticket")}>
                      Ticket No. {sortBy === "ticket" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                    </th>
                    <th>Passenger</th>
                    <th className="hide-mobile">Route</th>
                    <th className="hide-mobile" style={{ cursor: "pointer" }} onClick={() => toggleSort("date")}>
                      Date {sortBy === "date" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                    </th>
                    <th className="hide-mobile">Staff</th>
                    <th>Status</th>
                    <th className="hide-mobile">Method</th>
                    <th className="num" style={{ cursor: "pointer" }} onClick={() => toggleSort("rate")}>
                      Fare {sortBy === "rate" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                    </th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTickets.slice((page - 1) * 25, page * 25).map((t) => {
                    const due =
                      t.paymentStatus === "Refund" ? 0 : Math.max(0, t.rate - t.paidAmount);
                    const hasDistinctPayer =
                      Boolean(t.payingName?.trim()) &&
                      t.payingName.trim().toLowerCase() !== t.customerName.trim().toLowerCase();
                    return (
                      <tr key={t.id}>
                        <td>
                          <span className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)" }}>
                            #{t.ticketNumber}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{t.customerName}</div>
                          <div className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {t.contactNumber || "—"}
                          </div>
                          <div className="show-mobile" style={{ fontSize: 10.5, color: "var(--text-secondary)", fontWeight: 600 }}>
                            {formatRoute(t.fromLocation, t.toLocation)}
                          </div>
                        </td>
                        <td
                          className="mono hide-mobile"
                          style={{ fontWeight: 600, whiteSpace: "nowrap" }}
                          title={`${t.fromLocation} – ${t.toLocation}`}
                        >
                          {formatRoute(t.fromLocation, t.toLocation)}
                        </td>
                        <td className="hide-mobile" style={{ whiteSpace: "nowrap" }}>{formatDisplayDate(t.dateOfBooking)}</td>
                        <td className="hide-mobile">
                          <div style={{ fontSize: 12 }}>
                            <span style={{ color: "var(--text-muted)" }}>Booked:</span>{" "}
                            <strong className="mono" title={t.whoBooked}>
                              {formatNameInitials(t.whoBooked)}
                            </strong>
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                            {hasDistinctPayer && <>Payer: {t.payingName} · </>}
                            Rcvd:{" "}
                            <strong className="mono" title={t.whoReceivedPayment || undefined}>
                              {t.whoReceivedPayment ? formatNameInitials(t.whoReceivedPayment) : "—"}
                            </strong>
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
                              {formatDisplayDate(t.refundDate || t.dateOfPayment)}
                            </div>
                          )}
                        </td>
                        <td className="hide-mobile">
                          <span className="badge badge-neutral">
                            {t.paymentMethod === "None" ? "—" : t.paymentMethod}
                          </span>
                          {t.bankAccountName && (
                            <div
                              className="mono"
                              style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}
                              title={t.bankAccountName}
                            >
                              {formatBankInitials(t.bankAccountName)}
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
          <TablePagination
            totalItems={filteredTickets.length}
            page={page}
            pageSize={25}
            onPageChange={setPage}
          />
        </section>
      )}

      {/* TAB 3: DESTINATIONS / LOCATIONS DIRECTORY */}
      {activeTab === "locations" && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              Routes ({(state.locations || []).length})
            </h2>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setLocationName("");
                setLocationCode("");
                setAddLocationModalOpen(true);
              }}
            >
              <MapPinPlus size={14} /> Add Route
            </button>
          </div>
          <div className="table-wrap">
              {(state.locations || []).length === 0 ? (
                <div className="empty-state">
                  <MapPin size={26} opacity={0.4} />
                  <div className="empty-state-title">No locations</div>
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
                          <div style={{ display: "inline-flex", gap: 4 }}>
                            <button
                              type="button"
                              className="action-icon-btn edit"
                              title="Edit location"
                              aria-label={`Edit ${loc.name}`}
                              onClick={() => openEditLocation(loc)}
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              className="action-icon-btn delete"
                              title="Remove location from dropdowns"
                              aria-label={`Remove ${loc.name}`}
                              onClick={async () => {
                                const ok = await confirmAction({
                                  title: `Remove "${loc.name}"?`,
                                  message: "Remove this location from route dropdowns?",
                                  confirmLabel: "Remove",
                                  danger: true,
                                });
                                if (ok) void deleteLocation(loc.id);
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
          </div>
        </section>
      )}

      {/* TAB 4: STAFF DIRECTORY */}
      {activeTab === "staff" && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Staff ({state.staff.length})</h2>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setStaffName("");
                setStaffDesignation("Booking Staff");
                setStaffPhone("");
                setAddStaffModalOpen(true);
              }}
            >
              <UserPlus size={14} /> Add Staff
            </button>
          </div>
          <div className="table-wrap">
              {state.staff.length === 0 ? (
                <div className="empty-state">
                  <Users size={26} opacity={0.4} />
                  <div className="empty-state-title">No staff</div>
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
                          <div style={{ display: "inline-flex", gap: 4 }}>
                            <button
                              type="button"
                              className="action-icon-btn edit"
                              title="Edit staff"
                              aria-label={`Edit ${s.name}`}
                              onClick={() => openEditStaff(s)}
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              className="action-icon-btn delete"
                              title="Remove staff from dropdown"
                              onClick={async () => {
                                const ok = await confirmAction({
                                  title: `Remove "${s.name}"?`,
                                  message: "Remove this staff member from dropdowns?",
                                  confirmLabel: "Remove",
                                  danger: true,
                                });
                                if (ok) void deleteStaff(s.id);
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
          </div>
        </section>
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
                  {refundingTicket.customerName} (
                  {formatRoute(refundingTicket.fromLocation, refundingTicket.toLocation)}) · Paid:{" "}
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
                    <DateInput
                      id="ref-date"
                      value={refundDate}
                      onChange={(val) => val && setRefundDate(val)}
                      ariaLabel="Refund Date"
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

      {/* New / Edit Ticket Popup Modal (full-screen on mobile, wide popup on desktop) */}
      {(entryModalOpen || editingTicket) && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={editingTicket ? `Edit Ticket #${editingTicket.ticketNumber}` : "New Ticket"}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setEntryModalOpen(false);
              setEditingTicket(null);
            }
          }}
        >
          <div className="modal-card wide" style={{ maxWidth: 1040 }}>
            <div className="modal-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <TicketIcon size={17} />
                </div>
                <h2 className="card-title">
                  {editingTicket ? `Edit #${editingTicket.ticketNumber}` : "New Ticket"}
                </h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  setEntryModalOpen(false);
                  setEditingTicket(null);
                }}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <TicketForm
                editingTicket={editingTicket}
                onSuccess={(_ticket, keepOpen) => {
                  setEditingTicket(null);
                  if (!keepOpen) {
                    setEntryModalOpen(false);
                    setActiveTab("list");
                  }
                }}
                onCancelEdit={() => {
                  setEntryModalOpen(false);
                  setEditingTicket(null);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Add Route Modal (full-screen on mobile) */}
      {addLocationModalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Add Route"
          onClick={(e) => e.target === e.currentTarget && setAddLocationModalOpen(false)}
        >
          <div className="modal-card" style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <MapPinPlus size={17} />
                </div>
                <h2 className="card-title">Add Route</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setAddLocationModalOpen(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAddLocationSubmit}>
              <div className="modal-body stack-14">
                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="loc-name">
                      <span>
                        City / Location <span className="field-req">*</span>
                      </span>
                    </label>
                    <input
                      id="loc-name"
                      type="text"
                      className="input"
                      placeholder="City name"
                      value={locationName}
                      onChange={(e) => setLocationName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="loc-code">
                      <span>Code</span>
                    </label>
                    <input
                      id="loc-code"
                      type="text"
                      maxLength={10}
                      className="input mono"
                      placeholder="Optional"
                      value={locationCode}
                      onChange={(e) => setLocationCode(e.target.value.toUpperCase())}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setAddLocationModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="add-location-submit-btn"
                  className="btn btn-primary"
                  disabled={isSaving}
                >
                  <MapPinPlus size={14} /> Add Route
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Staff Modal (full-screen on mobile) */}
      {addStaffModalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Add Staff"
          onClick={(e) => e.target === e.currentTarget && setAddStaffModalOpen(false)}
        >
          <div className="modal-card" style={{ maxWidth: 500 }}>
            <div className="modal-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <UserPlus size={17} />
                </div>
                <h2 className="card-title">Add Staff</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setAddStaffModalOpen(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAddStaffSubmit}>
              <div className="modal-body stack-14">
                <div className="field">
                  <label className="field-label" htmlFor="stf-name">
                    <span>
                      Full Name <span className="field-req">*</span>
                    </span>
                  </label>
                  <input
                    id="stf-name"
                    type="text"
                    className="input"
                    placeholder="Full name"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="stf-desig">
                      <span>Role</span>
                    </label>
                    <input
                      id="stf-desig"
                      type="text"
                      className="input"
                      placeholder="Booking Staff"
                      value={staffDesignation}
                      onChange={(e) => setStaffDesignation(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="stf-phone">
                      <span>Phone</span>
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
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setAddStaffModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="add-staff-submit-btn"
                  className="btn btn-primary"
                  disabled={isSaving}
                >
                  <UserPlus size={14} /> Add Staff
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Destination Modal */}
      {editingLocation && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setEditingLocation(null)}
        >
          <div className="modal-card" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h2 className="card-title">Edit Location</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditingLocation(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleEditLocationSubmit}>
              <div className="modal-body stack-14">
                <div className="field">
                  <label className="field-label" htmlFor="edit-loc-name">
                    City / Location <span className="field-req">*</span>
                  </label>
                  <input
                    id="edit-loc-name"
                    type="text"
                    className="input"
                    value={editLocName}
                    onChange={(e) => setEditLocName(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="edit-loc-code">
                    Code
                  </label>
                  <input
                    id="edit-loc-code"
                    type="text"
                    maxLength={10}
                    className="input mono"
                    value={editLocCode}
                    onChange={(e) => setEditLocCode(e.target.value.toUpperCase())}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingLocation(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={isSaving}>
                  {isSaving ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editingStaff && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setEditingStaff(null)}
        >
          <div className="modal-card" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h2 className="card-title">Edit Staff</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditingStaff(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleEditStaffSubmit}>
              <div className="modal-body stack-14">
                <div className="field">
                  <label className="field-label" htmlFor="edit-stf-name">
                    Full Name <span className="field-req">*</span>
                  </label>
                  <input
                    id="edit-stf-name"
                    type="text"
                    className="input"
                    value={editStaffName}
                    onChange={(e) => setEditStaffName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="edit-stf-desig">
                      Role
                    </label>
                    <input
                      id="edit-stf-desig"
                      type="text"
                      className="input"
                      value={editStaffDesig}
                      onChange={(e) => setEditStaffDesig(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="edit-stf-phone">
                      Phone
                    </label>
                    <input
                      id="edit-stf-phone"
                      type="tel"
                      className="input mono"
                      value={editStaffPhone}
                      onChange={(e) => setEditStaffPhone(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingStaff(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={isSaving}>
                  {isSaving ? "Saving..." : "Save"}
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
