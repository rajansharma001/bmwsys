"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  Download,
  Info,
  Landmark,
  PlusCircle,
  Printer,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import StaffSelect from "@/components/StaffSelect";
import { exportToCSV, formatDDMMYYYY, formatNPR } from "@/lib/format";
import { Transaction, TransactionCategory, TransactionType } from "@/types";

type LedgerBookView = "cash" | "bank" | "all";

const CATEGORY_OPTIONS: Record<TransactionType, TransactionCategory[]> = {
  "Cash In": ["Other Income", "Ticket Payment"],
  "Cash Out": [
    "Office Expense",
    "Fuel Expense",
    "Vehicle Expense",
    "Employee Salary",
    "Customer Refund",
    "Other Expense",
  ],
  "Bank Deposit": ["Other Income", "Ticket Payment"],
  "Bank Withdrawal": [
    "Office Expense",
    "Vehicle Expense",
    "Employee Salary",
    "Customer Refund",
    "Other Expense",
  ],
  "Cash to Bank Transfer": ["Cash Deposit to Bank"],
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
    knownStaff,
    defaultBankAccount,
    addTransaction,
    deleteTransaction,
  } = useStore();

  const [bookView, setBookView] = useState<LedgerBookView>("cash");
  const [selectedBankId, setSelectedBankId] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  // New transaction form state
  const [txnType, setTxnType] = useState<TransactionType>("Cash In");
  const [txnDate, setTxnDate] = useState(selectedDate);
  const [category, setCategory] = useState<TransactionCategory>("Other Income");
  const [amount, setAmount] = useState<string>("");
  const [remarks, setRemarks] = useState<string>("");
  const [personName, setPersonName] = useState<string>(knownStaff[0] || "");
  const [referenceNo, setReferenceNo] = useState<string>("");
  const [txnBankId, setTxnBankId] = useState<string>(defaultBankAccount?.id || "");

  const handleTypeSelect = (nextType: TransactionType) => {
    setTxnType(nextType);
    setCategory(CATEGORY_OPTIONS[nextType][0]);
    if (!txnBankId && defaultBankAccount) {
      setTxnBankId(defaultBankAccount.id);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0 || !personName.trim()) return;

    const needsBank =
      txnType === "Bank Deposit" ||
      txnType === "Bank Withdrawal" ||
      txnType === "Cash to Bank Transfer";

    const ok = await addTransaction({
      date: txnDate,
      type: txnType,
      category,
      amount: numericAmount,
      remarks:
        remarks.trim() ||
        (txnType === "Cash to Bank Transfer"
          ? "Cash counter deposit transferred to bank"
          : `${txnType} — ${category}`),
      personName: personName.trim(),
      referenceNo: referenceNo.trim() || undefined,
      bankAccountId: needsBank ? txnBankId || defaultBankAccount?.id : undefined,
    });

    if (ok) {
      setAmount("");
      setRemarks("");
      setReferenceNo("");
    }
  };

  const totals = useMemo(() => {
    let cashIn = 0;
    let cashOut = 0;
    let bankDep = 0;
    let bankWith = 0;
    let transfers = 0;

    for (const tx of state.transactions) {
      if (tx.type === "Cash In") cashIn += tx.amount;
      else if (tx.type === "Cash Out") cashOut += tx.amount;
      else if (tx.type === "Bank Deposit") bankDep += tx.amount;
      else if (tx.type === "Bank Withdrawal") bankWith += tx.amount;
      else if (tx.type === "Cash to Bank Transfer") transfers += tx.amount;
    }

    return { cashIn, cashOut, bankDep, bankWith, transfers };
  }, [state.transactions]);

  // Build authentic chronological Running-Balance Ledger for Cash / Bank / Combined Daybook
  const ledgerBook = useMemo(() => {
    const earliestCashOpening = [...state.dailyClosings].sort((a, b) =>
      a.date.localeCompare(b.date)
    )[0];
    const cashOpeningBal = earliestCashOpening?.openingCash ?? 0;
    const cashOpeningDate = earliestCashOpening?.date ?? selectedDate;

    const defaultId = defaultBankAccount?.id;
    const selectedAccount =
      selectedBankId === "all"
        ? null
        : state.bankAccounts.find((b) => b.id === selectedBankId) ?? null;

    const bankOpeningBal = selectedAccount
      ? selectedAccount.openingBalance
      : state.bankAccounts.reduce((s, b) => s + b.openingBalance, 0);
    const bankOpeningDate =
      selectedAccount?.openingDate ??
      state.bankAccounts[0]?.openingDate ??
      selectedDate;

    let openingBalance = 0;
    let openingDate = selectedDate;
    let bookTitle = "";

    if (bookView === "cash") {
      openingBalance = cashOpeningBal;
      openingDate = cashOpeningDate;
      bookTitle = "Office Counter Cash Account Ledger";
    } else if (bookView === "bank") {
      openingBalance = bankOpeningBal;
      openingDate = bankOpeningDate;
      bookTitle = selectedAccount
        ? `${selectedAccount.name} (${selectedAccount.accountType}) Ledger`
        : "All Banks & Wallets Combined Ledger";
    } else {
      openingBalance = cashOpeningBal + bankOpeningBal;
      openingDate = cashOpeningDate < bankOpeningDate ? cashOpeningDate : bankOpeningDate;
      bookTitle = "Combined Cash + Bank Daybook Ledger";
    }

    const chronological = [...state.transactions].sort(
      (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
    );

    let running = openingBalance;
    const allRows: LedgerRow[] = [];

    for (const tx of chronological) {
      if (bookView === "cash") {
        if (
          tx.type !== "Cash In" &&
          tx.type !== "Cash Out" &&
          tx.type !== "Cash to Bank Transfer"
        ) {
          continue;
        }
        const debit = tx.type === "Cash In" ? tx.amount : 0;
        const credit =
          tx.type === "Cash Out" || tx.type === "Cash to Bank Transfer"
            ? tx.amount
            : 0;
        running = running + debit - credit;
        allRows.push({ tx, debit, credit, runningBalance: running });
      } else if (bookView === "bank") {
        if (
          tx.type !== "Bank Deposit" &&
          tx.type !== "Bank Withdrawal" &&
          tx.type !== "Cash to Bank Transfer"
        ) {
          continue;
        }
        const txAccId = tx.bankAccountId || defaultId;
        if (selectedAccount && txAccId !== selectedAccount.id) continue;

        const debit =
          tx.type === "Bank Deposit" || tx.type === "Cash to Bank Transfer"
            ? tx.amount
            : 0;
        const credit = tx.type === "Bank Withdrawal" ? tx.amount : 0;
        running = running + debit - credit;
        allRows.push({ tx, debit, credit, runningBalance: running });
      } else {
        // Combined Daybook: Cash->Bank transfer is a contra entry (0 net change to total funds!)
        const isTransfer = tx.type === "Cash to Bank Transfer";
        const debit =
          tx.type === "Cash In" || tx.type === "Bank Deposit" ? tx.amount : 0;
        const credit =
          tx.type === "Cash Out" || tx.type === "Bank Withdrawal" ? tx.amount : 0;
        if (!isTransfer) {
          running = running + debit - credit;
        }
        allRows.push({ tx, debit, credit, runningBalance: running });
      }
    }

    const q = query.trim().toLowerCase();
    const visibleRows = allRows.filter(({ tx }) => {
      if (dateFilter && tx.date !== dateFilter) return false;
      if (q) {
        const hay = `${tx.voucherNo} ${tx.type} ${tx.category} ${tx.remarks} ${tx.personName} ${tx.recordedBy} ${tx.referenceNo ?? ""} ${tx.bankAccountName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // When filtering by date (without text search), compute true Opening B/F & Closing C/F for that exact date
    let displayOpening = openingBalance;
    let displayOpeningDate = openingDate;
    let displayClosing = running;

    if (dateFilter && !q) {
      displayOpeningDate = dateFilter;
      const priorRows = allRows.filter(({ tx }) => tx.date < dateFilter);
      displayOpening =
        priorRows.length > 0
          ? priorRows[priorRows.length - 1].runningBalance
          : openingBalance;
      displayClosing =
        visibleRows.length > 0
          ? visibleRows[visibleRows.length - 1].runningBalance
          : displayOpening;
    }

    const totalDr = visibleRows.reduce((s, r) => s + r.debit, 0);
    const totalCr = visibleRows.reduce((s, r) => s + r.credit, 0);

    return {
      bookTitle,
      openingBalance: displayOpening,
      openingDate: displayOpeningDate,
      closingBalance: displayClosing,
      rows: visibleRows,
      totalDr,
      totalCr,
    };
  }, [
    state.transactions,
    state.dailyClosings,
    state.bankAccounts,
    defaultBankAccount,
    bookView,
    selectedBankId,
    query,
    dateFilter,
    selectedDate,
  ]);

  const handleExportLedgerCSV = () => {
    exportToCSV(
      `ledger-${bookView}-${selectedDate}.csv`,
      [
        "Date",
        "Voucher No.",
        "Ticket / Ref",
        "Particulars / Remarks",
        "Account / Type",
        "Person",
        "Dr. / In (Rs.)",
        "Cr. / Out (Rs.)",
        "Running Balance (Rs.)",
      ],
      [
        [
          formatDDMMYYYY(ledgerBook.openingDate),
          "OPENING",
          "—",
          "Opening Balance Brought Forward (B/F)",
          bookView.toUpperCase(),
          "—",
          "",
          "",
          ledgerBook.openingBalance,
        ],
        ...ledgerBook.rows.map((r) => [
          formatDDMMYYYY(r.tx.date),
          r.tx.voucherNo,
          r.tx.referenceNo ?? "",
          r.tx.remarks,
          r.tx.bankAccountName ? `${r.tx.type} (${r.tx.bankAccountName})` : r.tx.type,
          r.tx.personName,
          r.debit || "",
          r.credit || "",
          r.runningBalance,
        ]),
        [
          formatDDMMYYYY(selectedDate),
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

  const needsBankPicker =
    txnType === "Bank Deposit" ||
    txnType === "Bank Withdrawal" ||
    txnType === "Cash to Bank Transfer";

  const previewAmount = Number(amount) || 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Accounting Ledger &amp; Transactions</h1>
          <p className="page-subtitle">
            Double-column Debit (In) / Credit (Out) / Running Balance ledger for Office Cash, Muktinath Bank &amp; eSewa
          </p>
        </div>
        <div className="page-actions no-print">
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportLedgerCSV}>
            <Download size={14} /> Export Ledger CSV
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
            <Printer size={14} /> Print Ledger Sheet
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <section className="kpi-grid no-print">
        <div className="kpi-card">
          <div className="kpi-icon green">
            <ArrowDownLeft size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Total Cash In (Dr.)</div>
            <div className="kpi-value">{formatNPR(totals.cashIn)}</div>
            <div className="kpi-meta">Cash tickets + other cash</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon red">
            <ArrowUpRight size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Total Cash Out (Cr.)</div>
            <div className="kpi-value">{formatNPR(totals.cashOut)}</div>
            <div className="kpi-meta">+ {formatNPR(totals.transfers)} contra to bank</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon blue">
            <Landmark size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Bank &amp; Wallet Deposits</div>
            <div className="kpi-value">{formatNPR(totals.bankDep + totals.transfers)}</div>
            <div className="kpi-meta">
              Direct {formatNPR(totals.bankDep)} · Cash deposit {formatNPR(totals.transfers)}
            </div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon amber">
            <Wallet size={22} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Bank &amp; Wallet Withdrawals</div>
            <div className="kpi-value">{formatNPR(totals.bankWith)}</div>
            <div className="kpi-meta">Expenses, salaries &amp; refunds</div>
          </div>
        </div>
      </section>

      {/* Post New Ledger Voucher */}
      <section className="card no-print" style={{ marginBottom: 22 }}>
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon-badge">
              <PlusCircle size={18} />
            </div>
            <div>
              <h2 className="card-title">Post New Ledger Voucher</h2>
              <p className="card-subtitle">
                Cash In, Cash Out, Bank/eSewa Deposit, Withdrawal, or Contra Cash → Bank Transfer
              </p>
            </div>
          </div>
        </div>

        <div className="card-body">
          <form onSubmit={handleSubmit} className="stack-14">
            <div className="segmented" role="tablist" aria-label="Transaction type">
              {(
                [
                  { id: "Cash In", cls: "green" },
                  { id: "Cash Out", cls: "red" },
                  { id: "Bank Deposit", cls: "blue" },
                  { id: "Bank Withdrawal", cls: "red" },
                  { id: "Cash to Bank Transfer", cls: "teal" },
                ] as { id: TransactionType; cls: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`segmented-btn ${txnType === item.id ? `active ${item.cls}` : ""}`}
                  onClick={() => handleTypeSelect(item.id)}
                >
                  {item.id}
                </button>
              ))}
            </div>

            {txnType === "Cash to Bank Transfer" && (
              <div className="callout callout-info">
                <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  <strong>Contra Entry (No Double-Counting):</strong> Credits{" "}
                  <strong>Office Cash Ledger (Cr.)</strong> and Debits the selected{" "}
                  <strong>Bank / eSewa Ledger (Dr.)</strong> without creating duplicate revenue.
                </span>
              </div>
            )}

            <div className="form-grid-4">
              <div className="field">
                <label className="field-label" htmlFor="txn-date">
                  Voucher Date <span className="field-req">*</span>
                </label>
                <input
                  id="txn-date"
                  type="date"
                  className="input"
                  value={txnDate}
                  onChange={(e) => setTxnDate(e.target.value)}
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
                  {CATEGORY_OPTIONS[txnType].map((cat) => (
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
                    placeholder="5000"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>
              </div>

              {needsBankPicker ? (
                <div className="field">
                  <label className="field-label" htmlFor="txn-bank">
                    Bank / eSewa Account <span className="field-req">*</span>
                  </label>
                  <select
                    id="txn-bank"
                    className="select"
                    value={txnBankId || defaultBankAccount?.id || ""}
                    onChange={(e) => setTxnBankId(e.target.value)}
                  >
                    {state.bankAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.accountType})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <StaffSelect
                  id="txn-person"
                  label="Received / Paid By"
                  value={personName}
                  onChange={setPersonName}
                  required
                />
              )}
            </div>

            <div className={needsBankPicker ? "form-grid-4" : "form-grid-3"}>
              {needsBankPicker && (
                <StaffSelect
                  id="txn-person-b"
                  label="Received / Paid By"
                  value={personName}
                  onChange={setPersonName}
                  required
                />
              )}

              <div className="field field-span-2">
                <label className="field-label" htmlFor="txn-remarks">
                  Particulars / Remarks <span className="field-req">*</span>
                </label>
                <input
                  id="txn-remarks"
                  type="text"
                  className="input"
                  placeholder="e.g. Cash deposited into Muktinath Bikas Bank / Fuel expense"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="txn-ref">
                  Ref / Slip No.
                </label>
                <input
                  id="txn-ref"
                  type="text"
                  className="input mono"
                  placeholder="Optional e.g. DEP-8822"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                />
              </div>
            </div>

            <div className="txn-preview-card">
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)" }}>
                  Voucher Preview
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, color: "var(--brand-navy)", marginTop: 2 }}>
                  {txnType} · <span className="num">{formatNPR(previewAmount)}</span>
                  {needsBankPicker && (
                    <span style={{ fontWeight: 600, fontSize: 12.5, color: "var(--brand-primary)", marginLeft: 8 }}>
                      [
                      {state.bankAccounts.find((b) => b.id === txnBankId)?.name ||
                        defaultBankAccount?.name}
                      ]
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 2 }}>
                  {remarks.trim() || "Enter particulars above"} · {personName || "Select staff"}
                </div>
              </div>
              <button type="submit" id="save-txn-btn" className="btn btn-primary" disabled={isSaving}>
                <PlusCircle size={15} /> {isSaving ? "Posting..." : "Post Voucher"}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* LEDGER BOOK SELECTOR & FILTERS */}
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
        <div className="tabs-bar">
          <button
            type="button"
            className={`tab-btn ${bookView === "cash" ? "active" : ""}`}
            onClick={() => setBookView("cash")}
          >
            <Wallet size={14} /> Cash Ledger
          </button>
          <button
            type="button"
            className={`tab-btn ${bookView === "bank" ? "active" : ""}`}
            onClick={() => setBookView("bank")}
          >
            <Landmark size={14} /> Bank &amp; eSewa Ledger
          </button>
          <button
            type="button"
            className={`tab-btn ${bookView === "all" ? "active" : ""}`}
            onClick={() => setBookView("all")}
          >
            <BookOpen size={14} /> Combined Daybook
          </button>
        </div>

        <div className="filter-bar">
          {bookView === "bank" && (
            <select
              className="select"
              style={{ width: "auto", minWidth: 210 }}
              aria-label="Filter by Bank or Wallet Account"
              value={selectedBankId}
              onChange={(e) => setSelectedBankId(e.target.value)}
            >
              <option value="all">All Banks &amp; Wallets</option>
              {state.bankAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.accountType})
                </option>
              ))}
            </select>
          )}

          <div className="search-input-wrap" style={{ minWidth: 210 }}>
            <Search size={15} className="search-input-icon" />
            <input
              type="text"
              className="input"
              placeholder="Filter voucher, particulars, ticket..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <input
            type="date"
            className="input"
            style={{ width: "auto" }}
            aria-label="Filter ledger by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          />
        </div>
      </div>

      {/* AUTHENTIC DOUBLE-COLUMN ACCOUNTING LEDGER SHEET */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">{ledgerBook.bookTitle}</h2>
            <p className="card-subtitle">
              {state.settings.companyName} · Chronological Dr. / Cr. Running Balance Statement
            </p>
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
                <th>Vch No.</th>
                <th>Ref / Ticket</th>
                <th>Particulars / Remarks</th>
                <th>Account / Type</th>
                <th className="num">In / Dr. (Rs.)</th>
                <th className="num">Out / Cr. (Rs.)</th>
                <th className="num">Balance (Rs.)</th>
                <th className="no-print" style={{ textAlign: "right" }}>
                  Act
                </th>
              </tr>
            </thead>
            <tbody>
              {/* Opening Balance B/F Row */}
              <tr className="ledger-opening-row">
                <td style={{ whiteSpace: "nowrap" }}>{formatDDMMYYYY(ledgerBook.openingDate)}</td>
                <td className="mono" style={{ fontSize: 11.5 }}>B/F</td>
                <td>—</td>
                <td>Opening Balance Brought Forward</td>
                <td>{bookView === "cash" ? "Cash Counter" : bookView === "bank" ? "Bank / Wallet" : "Cash + Bank"}</td>
                <td className="ledger-dr">—</td>
                <td className="ledger-cr">—</td>
                <td className="ledger-bal">{formatNPR(ledgerBook.openingBalance)}</td>
                <td className="no-print" />
              </tr>

              {ledgerBook.rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="empty-state">
                    <ArrowLeftRight size={24} opacity={0.35} />
                    <div className="empty-state-title">No ledger vouchers match this view</div>
                  </td>
                </tr>
              ) : (
                ledgerBook.rows.map(({ tx, debit, credit, runningBalance }) => {
                  const isContra = tx.type === "Cash to Bank Transfer";
                  return (
                    <tr key={tx.id}>
                      <td style={{ whiteSpace: "nowrap" }}>{formatDDMMYYYY(tx.date)}</td>
                      <td className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                        {tx.voucherNo}
                      </td>
                      <td className="mono" style={{ fontSize: 12, fontWeight: 700, color: "var(--brand-primary)" }}>
                        {tx.referenceNo ? (tx.ticketId ? `#${tx.referenceNo}` : tx.referenceNo) : "—"}
                      </td>
                      <td style={{ maxWidth: 320 }}>
                        <div style={{ fontWeight: 600 }}>{tx.remarks}</div>
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                          {tx.personName} · {tx.category}
                          {isContra && bookView === "all" && " (Contra transfer — net Rs. 0)"}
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
                          {tx.bankAccountName ? tx.bankAccountName : tx.type}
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
                          <button
                            type="button"
                            className="action-icon-btn delete"
                            title="Delete manual voucher"
                            onClick={() => {
                              if (window.confirm(`Delete voucher ${tx.voucherNo} ("${tx.remarks}")?`)) {
                                void deleteTransaction(tx.id);
                              }
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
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
                  Closing Balance Carried Forward (C/F) · {ledgerBook.rows.length} voucher(s)
                </td>
                <td className="ledger-dr">{formatNPR(ledgerBook.totalDr, false)}</td>
                <td className="ledger-cr">{formatNPR(ledgerBook.totalCr, false)}</td>
                <td className="ledger-bal">{formatNPR(ledgerBook.closingBalance)}</td>
                <td className="no-print" />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
