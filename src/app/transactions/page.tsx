"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  Download,
  Edit3,
  FileSpreadsheet,
  Landmark,
  PlusCircle,
  Printer,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import StaffSelect from "@/components/StaffSelect";
import TablePagination from "@/components/TablePagination";
import DateInput from "@/components/DateInput";
import { PrintFooter, PrintLetterhead } from "@/components/PrintHeader";
import { exportToCSV, formatDateTime, formatDDMMYYYY, formatNameInitials, formatNPR, formatUpdatedTime } from "@/lib/format";
import { PaymentMethod, Transaction, TransactionCategory, TransactionType } from "@/types";

type EntryDirection = "in" | "out";

const CATEGORY_OPTIONS: Record<EntryDirection, TransactionCategory[]> = {
  in: ["Other Income", "Ticket Payment"],
  out: [
    "Office Expense",
    "Fuel Expense",
    "Vehicle Expense",
    "Employee Salary",
    "Customer Refund",
    "Other Expense",
  ],
};

interface LedgerRow {
  tx: Transaction;
  debit: number; // Inflow (Dr.)
  credit: number; // Outflow (Cr.)
  runningBalance: number;
}

export default function TransactionsLedgerPage() {
  const {
    state,
    isSaving,
    selectedDate,
    formatDisplayDate,
    knownStaff,
    defaultBankAccount,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    confirmAction,
  } = useStore();

  const [query, setQuery] = useState("");
  const [dateFilter, setDateFilter] = useState(selectedDate);
  const [syncedTopDate, setSyncedTopDate] = useState(selectedDate);
  const [page, setPage] = useState(1);

  if (syncedTopDate !== selectedDate) {
    setSyncedTopDate(selectedDate);
    setDateFilter(selectedDate);
    setPage(1);
  }
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [editingTxn, setEditingTxn] = useState<Transaction | null>(null);

  // Unified voucher modal state (all money goes into one combined ledger)
  const [direction, setDirection] = useState<EntryDirection>("in");
  const [txnDate, setTxnDate] = useState(selectedDate);
  const [category, setCategory] = useState<TransactionCategory>("Other Income");
  const [paymentMethod, setPaymentMethod] = useState<Exclude<PaymentMethod, "None">>("Bank Transfer");
  const [amount, setAmount] = useState<string>("");
  const [remarks, setRemarks] = useState<string>("");
  const [personName, setPersonName] = useState<string>(knownStaff[0] || "");
  const [referenceNo, setReferenceNo] = useState<string>("");

  const handleDirectionSelect = (nextDir: EntryDirection) => {
    setDirection(nextDir);
    setCategory(CATEGORY_OPTIONS[nextDir][0]);
  };

  const openNewVoucherModal = () => {
    setEditingTxn(null);
    setDirection("in");
    setCategory("Other Income");
    setPaymentMethod("Bank Transfer");
    setTxnDate(selectedDate);
    setAmount("");
    setRemarks("");
    setPersonName(knownStaff[0] || "");
    setReferenceNo("");
    setVoucherModalOpen(true);
  };

  const openEditVoucherModal = (tx: Transaction) => {
    const isIn = tx.type === "Cash In" || tx.type === "Bank Deposit";
    setEditingTxn(tx);
    setDirection(isIn ? "in" : "out");
    setCategory(tx.category);
    setPaymentMethod(
      tx.paymentMethod && tx.paymentMethod !== "None"
        ? tx.paymentMethod
        : tx.ledger === "Cash"
        ? "Cash"
        : "Bank Transfer"
    );
    setTxnDate(tx.date);
    setAmount(String(tx.amount));
    setRemarks(tx.remarks);
    setPersonName(tx.personName);
    setReferenceNo(tx.referenceNo || "");
    setVoucherModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0 || !personName.trim()) return;

    const txnType: TransactionType =
      direction === "in" ? "Bank Deposit" : "Bank Withdrawal";

    const payload = {
      date: txnDate,
      type: txnType,
      category,
      amount: numericAmount,
      remarks:
        remarks.trim() || `${direction === "in" ? "Receipt" : "Expense"} — ${category}`,
      personName: personName.trim(),
      referenceNo: referenceNo.trim() || undefined,
      bankAccountId: defaultBankAccount?.id,
      paymentMethod,
    };

    const ok = editingTxn
      ? await updateTransaction(editingTxn.id, payload)
      : await addTransaction(payload);

    if (ok) {
      setAmount("");
      setRemarks("");
      setReferenceNo("");
      setEditingTxn(null);
      setVoucherModalOpen(false);
    }
  };

  // Single Combined Ledger (Cash + Bank + eSewa all unified into one chronological running-balance book)
  const ledgerBook = useMemo(() => {
    const earliestCashOpening = [...state.dailyClosings].sort((a, b) =>
      a.date.localeCompare(b.date)
    )[0];
    const cashOpeningBal = earliestCashOpening?.openingCash ?? 0;
    const cashOpeningDate = earliestCashOpening?.date ?? selectedDate;

    const bankOpeningBal = state.bankAccounts.reduce((s, b) => s + b.openingBalance, 0);
    const bankOpeningDate = state.bankAccounts[0]?.openingDate ?? selectedDate;

    const openingBalance = cashOpeningBal + bankOpeningBal;
    const openingDate = cashOpeningDate < bankOpeningDate ? cashOpeningDate : bankOpeningDate;

    const chronological = [...state.transactions].sort(
      (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
    );

    let running = openingBalance;
    const allRows: LedgerRow[] = [];

    for (const tx of chronological) {
      const isTransfer = tx.type === "Cash to Bank Transfer";
      const debit = tx.type === "Cash In" || tx.type === "Bank Deposit" ? tx.amount : 0;
      const credit = tx.type === "Cash Out" || tx.type === "Bank Withdrawal" ? tx.amount : 0;
      if (!isTransfer) {
        running = running + debit - credit;
      }
      allRows.push({ tx, debit, credit, runningBalance: running });
    }

    const q = query.trim().toLowerCase();
    const visibleRows = allRows.filter(({ tx }) => {
      if (dateFilter && tx.date !== dateFilter) return false;
      if (q) {
        const hay = `${tx.voucherNo} ${tx.type} ${tx.category} ${tx.remarks} ${tx.personName} ${tx.recordedBy} ${tx.referenceNo ?? ""} ${tx.paymentMethod ?? ""} ${tx.bankAccountName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    let displayOpening = openingBalance;
    let displayOpeningDate = openingDate;
    let displayClosing = running;

    if (dateFilter) {
      displayOpeningDate = dateFilter;
      const priorRows = allRows.filter(({ tx }) => tx.date < dateFilter);
      const dayAllRows = allRows.filter(({ tx }) => tx.date === dateFilter);
      displayOpening =
        priorRows.length > 0
          ? priorRows[priorRows.length - 1].runningBalance
          : openingBalance;
      displayClosing =
        dayAllRows.length > 0
          ? dayAllRows[dayAllRows.length - 1].runningBalance
          : displayOpening;
    }

    const totalDr = visibleRows.reduce((s, r) => s + r.debit, 0);
    const totalCr = visibleRows.reduce((s, r) => s + r.credit, 0);

    return {
      openingBalance: displayOpening,
      openingDate: displayOpeningDate,
      closingBalance: displayClosing,
      rows: visibleRows,
      totalDr,
      totalCr,
    };
  }, [state.transactions, state.dailyClosings, state.bankAccounts, query, dateFilter, selectedDate]);

  const handleExportLedgerCSV = () => {
    exportToCSV(
      `combined-ledger-${dateFilter || selectedDate}.csv`,
      [
        "Date",
        "Updated",
        "Voucher No.",
        "Ticket / Ref",
        "Particulars",
        "Method",
        "Staff",
        "Dr. / In (Rs.)",
        "Cr. / Out (Rs.)",
        "Running Balance (Rs.)",
      ],
      [
        [
          formatDDMMYYYY(ledgerBook.openingDate),
          "—",
          "OPENING",
          "—",
          "Opening Balance Brought Forward (B/F)",
          "—",
          "—",
          "",
          "",
          ledgerBook.openingBalance,
        ],
        ...ledgerBook.rows.map((r) => [
          formatDDMMYYYY(r.tx.date),
          formatDateTime(r.tx.updatedAt || r.tx.createdAt),
          r.tx.voucherNo,
          r.tx.referenceNo ?? "",
          r.tx.remarks,
          r.tx.paymentMethod && r.tx.paymentMethod !== "None"
            ? r.tx.paymentMethod
            : r.tx.type,
          r.tx.personName,
          r.debit || "",
          r.credit || "",
          r.runningBalance,
        ]),
        [
          formatDDMMYYYY(dateFilter || selectedDate),
          "—",
          "CLOSING",
          "—",
          "Closing Balance Carried Forward (C/F)",
          "",
          "",
          ledgerBook.totalDr,
          ledgerBook.totalCr,
          ledgerBook.closingBalance,
        ],
      ]
    );
  };

  const previewAmount = Number(amount) || 0;

  return (
    <div>
      <PrintLetterhead
        title="Combined Accounting Ledger"
        subtitle={dateFilter ? `Filtered Date: ${formatDisplayDate(dateFilter)}` : "Complete Statement"}
        metaRight={[
          { label: "Opening", value: formatNPR(ledgerBook.openingBalance) },
          { label: "Closing", value: formatNPR(ledgerBook.closingBalance) },
        ]}
      />

      <div className="page-header">
        <div>
          <h1 className="page-title">Combined Ledger</h1>
        </div>
        <div className="page-actions no-print">
          <a href="/api/reports/export" className="btn btn-secondary btn-sm">
            <FileSpreadsheet size={14} /> Excel
          </a>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportLedgerCSV}>
            <Download size={14} /> CSV
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
            <Printer size={14} /> Print
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={openNewVoucherModal}
          >
            <PlusCircle size={14} /> New Voucher
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <section className="kpi-grid no-print">
        <div className="kpi-card">
          <div className="kpi-icon blue">
            <BookOpen size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Opening Balance</div>
            <div className="kpi-value">{formatNPR(ledgerBook.openingBalance)}</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon green">
            <ArrowDownLeft size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Total In (Dr.)</div>
            <div className="kpi-value">{formatNPR(ledgerBook.totalDr)}</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon red">
            <ArrowUpRight size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Total Out (Cr.)</div>
            <div className="kpi-value">{formatNPR(ledgerBook.totalCr)}</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon teal">
            <Landmark size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Closing Balance</div>
            <div className="kpi-value">{formatNPR(ledgerBook.closingBalance)}</div>
          </div>
        </div>
      </section>

      {/* Filters */}
      <div
        className="no-print"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 14,
          flexWrap: "wrap",
        }}
      >
        <div className="filter-bar" style={{ flex: 1 }}>
          <div className="search-input-wrap" style={{ minWidth: 240, maxWidth: 420 }}>
            <Search size={15} className="search-input-icon" />
            <input
              type="text"
              className="input"
              placeholder="Search voucher, particulars, ticket, staff..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <DateInput
            style={{ width: "auto" }}
            ariaLabel="Filter ledger by date"
            value={dateFilter}
            allowClear
            onChange={(val) => {
              setDateFilter(val);
              setPage(1);
            }}
          />

          <div className="dash-mini-tabs" role="tablist" aria-label="Ledger date scope">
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

          {(query || (dateFilter && dateFilter !== selectedDate)) && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setQuery("");
                setDateFilter(selectedDate);
                setPage(1);
              }}
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Unified Double-Column Ledger Sheet */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon-badge navy">
              <Wallet size={17} />
            </div>
            <h2 className="card-title">Combined Ledger</h2>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)" }}>
              Closing Balance (C/F)
            </div>
            <div className="mono" style={{ fontSize: 18, fontWeight: 800, color: "var(--brand-navy)" }}>
              {formatNPR(ledgerBook.closingBalance)}
            </div>
          </div>
        </div>

        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Updated</th>
                <th>Ref / Ticket</th>
                <th>Particulars</th>
                <th>Method</th>
                <th className="num">In / Dr. (Rs.)</th>
                <th className="num">Out / Cr. (Rs.)</th>
                <th className="num">Balance (Rs.)</th>
                <th className="no-print" style={{ textAlign: "right" }}>
                  Act
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="ledger-opening-row">
                <td style={{ whiteSpace: "nowrap" }}>{formatDisplayDate(ledgerBook.openingDate)}</td>
                <td>—</td>
                <td>—</td>
                <td>Opening Balance Brought Forward</td>
                <td>—</td>
                <td className="ledger-dr">—</td>
                <td className="ledger-cr">—</td>
                <td className="ledger-bal">{formatNPR(ledgerBook.openingBalance)}</td>
                <td className="no-print" />
              </tr>

              {ledgerBook.rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="empty-state">
                    <ArrowLeftRight size={24} opacity={0.35} />
                    <div className="empty-state-title">
                      {dateFilter ? `No vouchers on ${formatDisplayDate(dateFilter)}` : "No ledger vouchers"}
                    </div>
                  </td>
                </tr>
              ) : (
                ledgerBook.rows
                  .slice((page - 1) * 25, page * 25)
                  .map(({ tx, debit, credit, runningBalance }) => {
                    const isContra = tx.type === "Cash to Bank Transfer";
                    const methodLabel = isContra
                      ? "Transfer"
                      : tx.paymentMethod && tx.paymentMethod !== "None"
                      ? tx.paymentMethod === "Bank Transfer"
                        ? "Bank"
                        : tx.paymentMethod === "QR Payment"
                        ? "QR"
                        : tx.paymentMethod
                      : tx.ledger;
                    return (
                      <tr key={tx.id}>
                        <td style={{ whiteSpace: "nowrap" }}>{formatDisplayDate(tx.date)}</td>
                        <td
                          className="mono"
                          style={{ whiteSpace: "nowrap", fontSize: 11.5, color: "var(--text-muted)" }}
                          title={formatDateTime(tx.updatedAt || tx.createdAt)}
                        >
                          {formatUpdatedTime(tx.updatedAt || tx.createdAt)}
                        </td>
                        <td className="mono" style={{ fontSize: 12, fontWeight: 700, color: "var(--brand-primary)" }}>
                          {tx.referenceNo ? (tx.ticketId ? `#${tx.referenceNo}` : tx.referenceNo) : "—"}
                        </td>
                        <td style={{ maxWidth: 340 }}>
                          <div style={{ fontWeight: 600 }}>{tx.remarks}</div>
                          <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                            <span title={tx.personName}>
                              {tx.isAutoGenerated ? tx.personName : formatNameInitials(tx.personName)}
                            </span>{" "}
                            · {tx.category}
                            {isContra && " (Internal transfer · Rs. 0 net)"}
                          </div>
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <span
                            className={`badge ${
                              isContra
                                ? "badge-teal"
                                : debit > 0
                                ? "badge-green"
                                : "badge-red"
                            }`}
                          >
                            {methodLabel}
                          </span>
                        </td>
                        <td className="ledger-dr">
                          {debit > 0 ? formatNPR(debit, false) : "—"}
                        </td>
                        <td className="ledger-cr">
                          {credit > 0 ? formatNPR(credit, false) : "—"}
                        </td>
                        <td className="ledger-bal">{formatNPR(runningBalance)}</td>
                        <td className="no-print" style={{ textAlign: "right" }}>
                          {tx.isAutoGenerated ? (
                            <span className="badge badge-neutral" title="Managed via Ticket">
                              Auto
                            </span>
                          ) : (
                            <div style={{ display: "inline-flex", gap: 4 }}>
                              <button
                                type="button"
                                className="action-icon-btn edit"
                                title="Edit voucher"
                                onClick={() => openEditVoucherModal(tx)}
                              >
                                <Edit3 size={13} />
                              </button>
                              <button
                                type="button"
                                className="action-icon-btn delete"
                                title="Delete voucher"
                                onClick={async () => {
                                  const ok = await confirmAction({
                                    title: `Delete ${tx.voucherNo}?`,
                                    message: `Remove "${tx.remarks}" (${formatNPR(tx.amount)}) from the ledger?`,
                                    confirmLabel: "Delete",
                                    danger: true,
                                  });
                                  if (ok) void deleteTransaction(tx.id);
                                }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
              )}
            </tbody>
            <tfoot>
              <tr className="ledger-closing-row">
                <td colSpan={5}>
                  Closing Balance (C/F) · {ledgerBook.rows.length} vouchers
                </td>
                <td className="ledger-dr">{formatNPR(ledgerBook.totalDr, false)}</td>
                <td className="ledger-cr">{formatNPR(ledgerBook.totalCr, false)}</td>
                <td className="ledger-bal">{formatNPR(ledgerBook.closingBalance)}</td>
                <td className="no-print" />
              </tr>
            </tfoot>
          </table>
        </div>
        <TablePagination
          totalItems={ledgerBook.rows.length}
          page={page}
          pageSize={25}
          onPageChange={setPage}
        />
      </section>

      <PrintFooter />

      {/* Unified New / Edit Voucher Modal */}
      {voucherModalOpen && (
        <div
          className="modal-overlay no-print"
          onClick={(e) => e.target === e.currentTarget && setVoucherModalOpen(false)}
        >
          <div className="modal-card wide">
            <div className="modal-header">
              <h2 className="card-title">
                {editingTxn ? `Edit ${editingTxn.voucherNo}` : "New Voucher"}
              </h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setVoucherModalOpen(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body stack-14">
                <div className="segmented" role="tablist" aria-label="Entry direction">
                  <button
                    type="button"
                    className={`segmented-btn ${direction === "in" ? "active green" : ""}`}
                    onClick={() => handleDirectionSelect("in")}
                  >
                    <ArrowDownLeft size={14} /> Money In (Dr.)
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${direction === "out" ? "active red" : ""}`}
                    onClick={() => handleDirectionSelect("out")}
                  >
                    <ArrowUpRight size={14} /> Money Out (Cr.)
                  </button>
                </div>

                <div className="form-grid-3">
                  <div className="field">
                    <label className="field-label" htmlFor="txn-date">
                      Date <span className="field-req">*</span>
                    </label>
                    <DateInput
                      id="txn-date"
                      value={txnDate}
                      onChange={(val) => val && setTxnDate(val)}
                      required
                    />
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="txn-category">
                      Category <span className="field-req">*</span>
                    </label>
                    <select
                      id="txn-category"
                      className="select"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as TransactionCategory)}
                    >
                      {CATEGORY_OPTIONS[direction].map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="txn-amount">
                      Amount (Rs.) <span className="field-req">*</span>
                    </label>
                    <div className="input-prefix-wrap">
                      <span className="input-prefix">Rs.</span>
                      <input
                        id="txn-amount"
                        type="number"
                        min={1}
                        className="input num"
                        placeholder="0"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="form-grid-3">
                  <div className="field">
                    <label className="field-label" htmlFor="txn-method">
                      Method
                    </label>
                    <select
                      id="txn-method"
                      className="select"
                      value={paymentMethod}
                      onChange={(e) =>
                        setPaymentMethod(e.target.value as Exclude<PaymentMethod, "None">)
                      }
                    >
                      <option value="Bank Transfer">Bank</option>
                      <option value="Cash">Cash</option>
                      <option value="eSewa">eSewa</option>
                      <option value="QR Payment">QR</option>
                    </select>
                  </div>

                  <StaffSelect
                    id="txn-person"
                    label="Staff"
                    value={personName}
                    onChange={setPersonName}
                    required
                  />

                  <div className="field">
                    <label className="field-label" htmlFor="txn-ref">
                      Ref / Slip No.
                    </label>
                    <input
                      id="txn-ref"
                      type="text"
                      className="input mono"
                      placeholder="Optional"
                      value={referenceNo}
                      onChange={(e) => setReferenceNo(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="txn-remarks">
                    Particulars <span className="field-req">*</span>
                  </label>
                  <input
                    id="txn-remarks"
                    type="text"
                    className="input"
                    placeholder="Description"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setVoucherModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="save-txn-btn"
                  className={`btn ${direction === "in" ? "btn-success" : "btn-danger"}`}
                  disabled={isSaving}
                >
                  <PlusCircle size={15} /> {isSaving ? "Saving..." : `Save ${formatNPR(previewAmount)}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
