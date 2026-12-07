"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpenCheck,
  Download,
  Edit3,
  History,
  Landmark,
  Plus,
  PlusCircle,
  Printer,
  Save,
  Smartphone,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import DateInput from "@/components/DateInput";
import { PrintFooter, PrintLetterhead } from "@/components/PrintHeader";
import {
  exportToCSV,
  formatBankInitials,
  formatDateTime,
  formatDDMMYYYY,
  formatNameInitials,
  formatNPR,
  formatShortDate,
  formatUpdatedTime,
} from "@/lib/format";
import { formatBSDate } from "@/lib/nepaliDate";
import { BankAccount, BankAccountType, SystemBalanceEntry } from "@/types";

function shouldAutoOpenAddBank(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("addBank") === "1";
}

export default function BalancesPage() {
  const {
    state,
    isSaving,
    selectedDate,
    calendarMode,
    formatDisplayDate,
    defaultBankAccount,
    bankAccountSummaries,
    bankSummary,
    getDailyCashSummary,
    latestSystemBalance,
    addBankAccount,
    updateBankAccount,
    deleteBankAccount,
    addSystemBalance,
    editSystemBalance,
    deleteSystemBalance,
    confirmAction,
  } = useStore();

  const [activeTab, setActiveTab] = useState<"bank" | "system" | "comparison">("bank");

  // Bank / eSewa Statement filters (defaults to Today / selectedDate, sorted by updatedAt DESC)
  const [selectedBankId, setSelectedBankId] = useState<string>("all");
  const [bankPeriod, setBankPeriod] = useState<"daily" | "weekly" | "monthly" | "all">("daily");
  const [bankSortDir, setBankSortDir] = useState<"desc" | "asc">("desc");

  // Add / Edit Bank or eSewa Account Modal
  const [bankModalOpen, setBankModalOpen] = useState<boolean>(shouldAutoOpenAddBank);
  const [editingBank, setEditingBank] = useState<BankAccount | null>(null);
  const [bankName, setBankName] = useState("");
  const [bankType, setBankType] = useState<BankAccountType>("Bank");
  const [bankNumber, setBankNumber] = useState("");
  const [bankBranch, setBankBranch] = useState("");
  const [bankOpening, setBankOpening] = useState("0");
  const [bankOpeningDate, setBankOpeningDate] = useState(selectedDate);
  const [bankIsDefault, setBankIsDefault] = useState(false);

  // Manual System Balance Modal
  const [sysModalOpen, setSysModalOpen] = useState(false);
  const [sysDate, setSysDate] = useState(selectedDate);
  const [sysAmount, setSysAmount] = useState("");
  const [sysRemarks, setSysRemarks] = useState("");

  // Edit System Balance Modal
  const [editingEntry, setEditingEntry] = useState<SystemBalanceEntry | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editRemarks, setEditRemarks] = useState("");
  const [editNote, setEditNote] = useState("");
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const todayCash = getDailyCashSummary(selectedDate);

  const openAddBankModal = (preset?: "Bank" | "eSewa" | "Khalti") => {
    setEditingBank(null);
    if (preset === "eSewa") {
      setBankName("eSewa Business Wallet");
      setBankType("eSewa");
      setBankNumber("");
      setBankBranch("eSewa Merchant");
    } else if (preset === "Khalti") {
      setBankName("Khalti Digital Wallet");
      setBankType("Khalti");
      setBankNumber("");
      setBankBranch("Khalti Merchant");
    } else {
      setBankName("");
      setBankType("Bank");
      setBankNumber("");
      setBankBranch("");
    }
    setBankOpening("0");
    setBankOpeningDate(selectedDate);
    setBankIsDefault(false);
    setBankModalOpen(true);
  };

  const openEditBankModal = (acc: BankAccount) => {
    setEditingBank(acc);
    setBankName(acc.name);
    setBankType(acc.accountType);
    setBankNumber(acc.accountNumber);
    setBankBranch(acc.branchOrProvider);
    setBankOpening(String(acc.openingBalance));
    setBankOpeningDate(acc.openingDate);
    setBankIsDefault(acc.isDefault);
    setBankModalOpen(true);
  };

  const handleBankModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: bankName.trim(),
      accountType: bankType,
      accountNumber: bankNumber.trim(),
      branchOrProvider: bankBranch.trim(),
      openingBalance: Math.max(0, Number(bankOpening) || 0),
      openingDate: bankOpeningDate,
      isDefault: bankIsDefault,
    };
    const ok = editingBank
      ? await updateBankAccount(editingBank.id, payload)
      : await addBankAccount(payload);
    if (ok) {
      setBankModalOpen(false);
      setEditingBank(null);
    }
  };

  // System Balance History with Previous Comparison
  const systemHistory = useMemo(() => {
    const asc = [...state.systemBalances].sort((a, b) => a.date.localeCompare(b.date));
    const enriched = asc.map((entry, idx) => {
      const prev = idx > 0 ? asc[idx - 1] : null;
      const diff = prev ? entry.amount - prev.amount : null;
      return { ...entry, previousAmount: prev?.amount ?? null, diff };
    });
    return { asc: enriched, desc: [...enriched].reverse() };
  }, [state.systemBalances]);

  // Ledger-Style Bank / eSewa Account Statement
  const bankStatement = useMemo(() => {
    const defaultId = defaultBankAccount?.id;
    const selectedAccount =
      selectedBankId === "all"
        ? null
        : state.bankAccounts.find((b) => b.id === selectedBankId) ?? null;

    const openingBalance = selectedAccount
      ? selectedAccount.openingBalance
      : state.bankAccounts.reduce((sum, b) => sum + b.openingBalance, 0);
    const openingDate =
      selectedAccount?.openingDate ||
      defaultBankAccount?.openingDate ||
      selectedDate;

    const bankTxns = state.transactions
      .filter(
        (tx) =>
          tx.type === "Bank Deposit" ||
          tx.type === "Bank Withdrawal" ||
          tx.type === "Cash to Bank Transfer"
      )
      .filter((tx) => {
        if (!selectedAccount) return true;
        const txAccId = tx.bankAccountId || defaultId;
        return txAccId === selectedAccount.id;
      })
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          (a.updatedAt || a.createdAt).localeCompare(b.updatedAt || b.createdAt)
      );

    let running = openingBalance;
    const withRunning = [];
    for (const tx of bankTxns) {
      const deposit =
        tx.type === "Bank Deposit" || tx.type === "Cash to Bank Transfer" ? tx.amount : 0;
      const withdrawal = tx.type === "Bank Withdrawal" ? tx.amount : 0;
      running = running + deposit - withdrawal;
      withRunning.push({ ...tx, deposit, withdrawal, runningBalance: running });
    }

    let periodStartDate: string | null = null;
    if (bankPeriod === "daily") {
      periodStartDate = selectedDate;
    } else if (bankPeriod === "weekly") {
      const target = new Date(selectedDate + "T00:00:00");
      const weekAgo = new Date(target);
      weekAgo.setDate(target.getDate() - 7);
      const y = weekAgo.getFullYear();
      const m = String(weekAgo.getMonth() + 1).padStart(2, "0");
      const d = String(weekAgo.getDate()).padStart(2, "0");
      periodStartDate = `${y}-${m}-${d}`;
    } else if (bankPeriod === "monthly") {
      periodStartDate = `${selectedDate.slice(0, 7)}-01`;
    }

    const filtered = withRunning.filter((tx) => {
      if (bankPeriod === "daily") return tx.date === selectedDate;
      if (bankPeriod === "weekly") {
        return Boolean(periodStartDate && tx.date >= periodStartDate && tx.date <= selectedDate);
      }
      if (bankPeriod === "monthly") return tx.date.startsWith(selectedDate.slice(0, 7));
      return true;
    });

    let displayOpening = openingBalance;
    let displayOpeningDate = openingDate;
    let displayClosing = running;

    if (periodStartDate) {
      displayOpeningDate = periodStartDate;
      const priorRows = withRunning.filter((tx) => tx.date < periodStartDate!);
      displayOpening =
        priorRows.length > 0
          ? priorRows[priorRows.length - 1].runningBalance
          : openingBalance;
      displayClosing =
        filtered.length > 0
          ? filtered[filtered.length - 1].runningBalance
          : displayOpening;
    }

    const totalDeposits = filtered.reduce((s, r) => s + r.deposit, 0);
    const totalWithdrawals = filtered.reduce((s, r) => s + r.withdrawal, 0);

    // Sort displayed Bank Ledger rows by updated date (preserving accurate per-row running balance)
    const sortedRows = [...filtered].sort((a, b) => {
      const aUpd = a.updatedAt || a.createdAt;
      const bUpd = b.updatedAt || b.createdAt;
      return bankSortDir === "desc"
        ? bUpd.localeCompare(aUpd) || b.createdAt.localeCompare(a.createdAt)
        : aUpd.localeCompare(bUpd) || a.createdAt.localeCompare(b.createdAt);
    });

    return {
      title: selectedAccount
        ? `${selectedAccount.name} (${selectedAccount.accountType}) Ledger`
        : "Combined Bank & Digital Wallet Ledger",
      openingBalance: displayOpening,
      openingDate: displayOpeningDate,
      closingBalance: displayClosing,
      rows: sortedRows,
      totalDeposits,
      totalWithdrawals,
    };
  }, [
    state.transactions,
    state.bankAccounts,
    defaultBankAccount,
    selectedBankId,
    bankPeriod,
    bankSortDir,
    selectedDate,
  ]);

  const handleAddSystemBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(sysAmount);
    if (Number.isNaN(amt) || amt < 0 || sysAmount.trim() === "") return;
    const ok = await addSystemBalance({ date: sysDate, amount: amt, remarks: sysRemarks });
    if (ok) {
      setSysAmount("");
      setSysRemarks("");
      setSysModalOpen(false);
    }
  };

  const openEditModal = (entry: SystemBalanceEntry) => {
    setEditingEntry(entry);
    setEditAmount(String(entry.amount));
    setEditRemarks(entry.remarks);
    setEditNote("");
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    const ok = await editSystemBalance(editingEntry.id, {
      amount: Math.max(0, Number(editAmount) || 0),
      remarks: editRemarks,
      editNote: editNote || "Adjusted balance after reconciliation",
    });
    if (ok) setEditingEntry(null);
  };

  const handleExportBankCSV = () => {
    exportToCSV(
      `bank-ledger-${selectedDate}.csv`,
      ["Date", "Updated", "Voucher", "Account", "Particulars", "Ref No.", "Dr. Deposit (Rs.)", "Cr. Withdrawal (Rs.)", "Running Balance (Rs.)"],
      [
        [
          formatDDMMYYYY(bankStatement.openingDate),
          "—",
          "B/F",
          selectedBankId === "all" ? "All Accounts" : bankStatement.title,
          "Opening Balance Brought Forward",
          "—",
          "",
          "",
          bankStatement.openingBalance,
        ],
        ...bankStatement.rows.map((row) => [
          formatDDMMYYYY(row.date),
          formatDateTime(row.updatedAt || row.createdAt),
          row.voucherNo,
          row.bankAccountName || defaultBankAccount?.name || "Muktinath Bank",
          row.remarks,
          row.referenceNo ?? "",
          row.deposit || "",
          row.withdrawal || "",
          row.runningBalance,
        ]),
      ]
    );
  };

  const chartPoints = useMemo(() => {
    const list = systemHistory.asc;
    if (list.length === 0) return [];
    const maxVal = Math.max(...list.map((d) => d.amount), 1);
    const minVal = Math.min(...list.map((d) => d.amount), 0);
    const range = Math.max(maxVal - minVal, 1000);
    return list.map((d, idx) => {
      const x = list.length === 1 ? 260 : 48 + (idx / (list.length - 1)) * 424;
      const y = 132 - ((d.amount - minVal) / range) * 96;
      return { x, y, ...d };
    });
  }, [systemHistory.asc]);

  const combinedCalculated = bankSummary.closingBalance + todayCash.expectedClosingCash;

  return (
    <div>
      <PrintLetterhead
        title={
          activeTab === "bank"
            ? bankStatement.title
            : activeTab === "system"
            ? "System Balance History"
            : "Liquidity Summary"
        }
        metaRight={[
          { label: "Closing Balance", value: formatNPR(bankStatement.closingBalance) },
        ]}
      />

      <div className="page-header">
        <div>
          <h1 className="page-title">Banks &amp; System Balances</h1>
        </div>
        <div className="page-actions no-print">
          <div className="tabs-bar">
            <button
              type="button"
              className={`tab-btn ${activeTab === "bank" ? "active" : ""}`}
              onClick={() => setActiveTab("bank")}
            >
              <Landmark size={15} /> Accounts ({state.bankAccounts.length})
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === "system" ? "active" : ""}`}
              onClick={() => setActiveTab("system")}
            >
              <BookOpenCheck size={15} /> System Balance
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === "comparison" ? "active" : ""}`}
              onClick={() => setActiveTab("comparison")}
            >
              <Wallet size={15} /> Comparison
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1: BANK & DIGITAL WALLETS */}
      {activeTab === "bank" && (
        <div className="stack-20">
          {/* Quick Account Management Strip */}
          <section className="card no-print">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <Landmark size={17} />
                </div>
                <div>
                  <h2 className="card-title">
                    Bank &amp; Wallet Accounts ·{" "}
                    <span className="num" style={{ color: "var(--brand-primary)" }}>
                      {formatNPR(bankSummary.closingBalance)}
                    </span>
                  </h2>
                </div>
              </div>
              <div className="page-actions">
                <button
                  type="button"
                  id="add-esewa-btn"
                  className="btn btn-secondary btn-sm"
                  onClick={() => openAddBankModal("eSewa")}
                >
                  <Smartphone size={14} color="#108550" /> + eSewa
                </button>
                <button
                  type="button"
                  id="add-bank-btn"
                  className="btn btn-primary btn-sm"
                  onClick={() => openAddBankModal("Bank")}
                >
                  <Plus size={14} /> Add Account
                </button>
              </div>
            </div>

            <div className="card-body">
              <div className="three-col-grid">
                {bankAccountSummaries.map((item) => {
                  const isSelected = selectedBankId === item.account.id;
                  return (
                    <div
                      key={item.account.id}
                      style={{
                        border: isSelected
                          ? "2px solid var(--brand-primary)"
                          : "1px solid var(--border-light)",
                        borderRadius: 14,
                        padding: 16,
                        background: isSelected ? "var(--brand-primary-soft)" : "var(--bg-surface)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            <span
                              className={`badge ${
                                item.account.accountType === "eSewa"
                                  ? "badge-green"
                                  : item.account.accountType === "Khalti"
                                  ? "badge-teal"
                                  : "badge-blue"
                              }`}
                            >
                              {item.account.accountType}
                            </span>
                            {item.account.isDefault && (
                              <span className="badge badge-amber">
                                <Star size={11} /> Default
                              </span>
                            )}
                          </div>
                          <div style={{ fontWeight: 800, fontSize: 15, color: "var(--brand-navy)", marginTop: 6 }}>
                            {item.account.name}
                          </div>
                          <div className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                            {item.account.accountNumber}
                            {item.account.branchOrProvider ? ` · ${item.account.branchOrProvider}` : ""}
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: 4 }}>
                          <button
                            type="button"
                            className="action-icon-btn edit"
                            title="Edit account or opening balance"
                            onClick={() => openEditBankModal(item.account)}
                          >
                            <Edit3 size={13} />
                          </button>
                          {state.bankAccounts.length > 1 && (
                            <button
                              type="button"
                              className="action-icon-btn delete"
                              title="Remove account"
                              onClick={async () => {
                                const ok = await confirmAction({
                                  title: `Remove "${item.account.name}"?`,
                                  message: "Deactivate this bank/wallet account from active lists?",
                                  confirmLabel: "Remove",
                                  danger: true,
                                });
                                if (ok) void deleteBankAccount(item.account.id);
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mono" style={{ fontSize: 24, fontWeight: 800, color: "var(--brand-primary)" }}>
                        {formatNPR(item.closingBalance)}
                      </div>

                      <div style={{ fontSize: 11.5, color: "var(--text-secondary)", display: "flex", justifyContent: "space-between", borderTop: "1px dashed var(--border-light)", paddingTop: 8 }}>
                        <span>Open: {formatNPR(item.openingBalance, false)}</span>
                        <span style={{ color: "var(--green-text)", fontWeight: 600 }}>
                          +{formatNPR(item.totalDeposits, false)}
                        </span>
                        <span style={{ color: "var(--red-text)", fontWeight: 600 }}>
                          −{formatNPR(item.totalWithdrawals, false)}
                        </span>
                      </div>

                      <button
                        type="button"
                        className={`btn btn-xs ${isSelected ? "btn-primary" : "btn-secondary"}`}
                        onClick={() =>
                          setSelectedBankId(isSelected ? "all" : item.account.id)
                        }
                      >
                        {isSelected ? "Showing This Ledger (Click for All)" : "View Account Ledger"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Authentic Double-Column Bank / eSewa Ledger Statement */}
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">{bankStatement.title}</h2>
                <p className="card-subtitle">
                  Closing Balance = Opening Balance + Deposits (Dr.) − Withdrawals (Cr.)
                </p>
              </div>
              <div className="page-actions no-print">
                <select
                  className="select"
                  style={{ width: "auto" }}
                  value={selectedBankId}
                  onChange={(e) => setSelectedBankId(e.target.value)}
                >
                  <option value="all">All Banks &amp; Wallets</option>
                  {state.bankAccounts.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>

                <select
                  className="select"
                  style={{ width: "auto" }}
                  value={bankPeriod}
                  onChange={(e) =>
                    setBankPeriod(e.target.value as "daily" | "weekly" | "monthly" | "all")
                  }
                >
                  <option value="daily">Daily ({formatDisplayDate(selectedDate)})</option>
                  <option value="weekly">Last 7 Days</option>
                  <option value="monthly">This Month</option>
                  <option value="all">All Time</option>
                </select>

                <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportBankCSV}>
                  <Download size={14} /> Export CSV
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
                  <Printer size={14} /> Print Statement
                </button>
              </div>
            </div>

            <div className="table-wrap">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th
                      style={{ cursor: "pointer", userSelect: "none", whiteSpace: "nowrap" }}
                      title="Sorted by updated date — click to toggle order"
                      onClick={() => setBankSortDir((d) => (d === "desc" ? "asc" : "desc"))}
                    >
                      Updated {bankSortDir === "desc" ? "↓" : "↑"}
                    </th>
                    <th>Account</th>
                    <th>Particulars / Description</th>
                    <th>Ref / Ticket</th>
                    <th className="num">Deposit / Dr. (Rs.)</th>
                    <th className="num">Withdrawal / Cr. (Rs.)</th>
                    <th className="num">Balance (Rs.)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="ledger-opening-row">
                    <td>{formatDisplayDate(bankStatement.openingDate)}</td>
                    <td>—</td>
                    <td>{selectedBankId === "all" ? "All Accounts" : "Selected"}</td>
                    <td>Opening Balance Brought Forward</td>
                    <td>—</td>
                    <td className="ledger-dr">—</td>
                    <td className="ledger-cr">—</td>
                    <td className="ledger-bal">{formatNPR(bankStatement.openingBalance)}</td>
                  </tr>
                  {bankStatement.rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="empty-state" style={{ padding: "24px 16px" }}>
                        No bank entries for {bankPeriod === "daily" ? formatDisplayDate(selectedDate) : "selected period"}
                      </td>
                    </tr>
                  ) : (
                    bankStatement.rows.map((row) => (
                      <tr key={row.id}>
                        <td style={{ whiteSpace: "nowrap" }}>{formatDisplayDate(row.date)}</td>
                        <td
                          className="mono"
                          style={{ whiteSpace: "nowrap", fontSize: 11.5, color: "var(--text-muted)" }}
                          title={formatDateTime(row.updatedAt || row.createdAt)}
                        >
                          {formatUpdatedTime(row.updatedAt || row.createdAt)}
                        </td>
                        <td
                          className="mono"
                          style={{ fontWeight: 700, fontSize: 12.5, whiteSpace: "nowrap" }}
                          title={row.bankAccountName || defaultBankAccount?.name || "Muktinath Bank"}
                        >
                          {formatBankInitials(
                            row.bankAccountName || defaultBankAccount?.name || "Muktinath Bank"
                          )}
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>{row.remarks}</div>
                          <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {row.type} ·{" "}
                            <span title={row.personName}>
                              {row.isAutoGenerated ? row.personName : formatNameInitials(row.personName)}
                            </span>
                          </span>
                        </td>
                        <td className="mono" style={{ fontSize: 12 }}>
                          {row.referenceNo || "—"}
                        </td>
                        <td className="ledger-dr">
                          {row.deposit > 0 ? formatNPR(row.deposit, false) : "—"}
                        </td>
                        <td className="ledger-cr">
                          {row.withdrawal > 0 ? formatNPR(row.withdrawal, false) : "—"}
                        </td>
                        <td className="ledger-bal">{formatNPR(row.runningBalance)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="ledger-closing-row">
                    <td colSpan={5}>Closing Balance Carried Forward (C/F)</td>
                    <td className="ledger-dr">{formatNPR(bankStatement.totalDeposits, false)}</td>
                    <td className="ledger-cr">{formatNPR(bankStatement.totalWithdrawals, false)}</td>
                    <td className="ledger-bal">{formatNPR(bankStatement.closingBalance)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: SYSTEM BALANCE (DATA-FIRST + MODAL ENTRY) */}
      {activeTab === "system" && (
        <div className="stack-20">
          <section className="card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-badge navy">
                  <TrendingUp size={17} />
                </div>
                <div>
                  <h2 className="card-title">
                    System Balance Trend ·{" "}
                    <span className="num" style={{ color: "var(--brand-primary)" }}>
                      {latestSystemBalance ? formatNPR(latestSystemBalance.amount) : "—"}
                    </span>
                  </h2>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setSysDate(selectedDate);
                  setSysModalOpen(true);
                }}
              >
                <PlusCircle size={14} /> Record Balance
              </button>
            </div>
            <div className="card-body">
              {chartPoints.length === 0 ? (
                <div className="empty-state">No entries</div>
              ) : (
                <svg viewBox="0 0 520 170" style={{ width: "100%", height: "auto", maxHeight: 230, display: "block" }}>
                  <defs>
                    <linearGradient id="sysArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1a63e0" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#1a63e0" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>
                  {[36, 84, 132].map((y) => (
                    <line key={y} x1="24" y1={y} x2="496" y2={y} stroke="var(--border-light)" strokeDasharray="4 4" />
                  ))}
                  {chartPoints.length > 1 && (
                    <>
                      <polygon
                        fill="url(#sysArea)"
                        points={`${chartPoints[0].x},142 ${chartPoints
                          .map((p) => `${p.x},${p.y}`)
                          .join(" ")} ${chartPoints[chartPoints.length - 1].x},142`}
                      />
                      <polyline
                        fill="none"
                        stroke="var(--brand-primary)"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={chartPoints.map((p) => `${p.x},${p.y}`).join(" ")}
                      />
                    </>
                  )}
                  {chartPoints.map((p) => (
                    <g key={p.id}>
                      <circle cx={p.x} cy={p.y} r="5.5" fill="var(--bg-surface)" stroke="var(--brand-primary)" strokeWidth="3" />
                      <text x={p.x} y={p.y - 12} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--brand-navy)">
                        {formatNPR(p.amount, false)}
                      </text>
                      <text x={p.x} y={160} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
                        {calendarMode === "BS"
                          ? formatBSDate(p.date, true).replace(/,\s*\d{4}$/, "")
                          : formatShortDate(p.date).replace(/,\s*\d{4}$/, "")}
                      </text>
                    </g>
                  ))}
                </svg>
              )}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">History ({systemHistory.desc.length})</h2>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th className="num">System Balance</th>
                    <th className="num">Previous Balance</th>
                    <th className="num">Difference</th>
                    <th>Remarks</th>
                    <th>Entered By &amp; Time</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {systemHistory.desc.map((entry) => (
                    <React.Fragment key={entry.id}>
                      <tr>
                        <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                          {formatDisplayDate(entry.date)}
                        </td>
                        <td className="num" style={{ fontWeight: 800, color: "var(--brand-navy)", fontSize: 14 }}>
                          {formatNPR(entry.amount)}
                        </td>
                        <td className="num" style={{ color: "var(--text-secondary)" }}>
                          {entry.previousAmount !== null ? formatNPR(entry.previousAmount) : "—"}
                        </td>
                        <td className="num">
                          {entry.diff === null ? (
                            <span className="badge badge-neutral">Baseline</span>
                          ) : entry.diff >= 0 ? (
                            <span className="badge badge-green">
                              <TrendingUp size={12} /> +{formatNPR(entry.diff)}
                            </span>
                          ) : (
                            <span className="badge badge-red">
                              <TrendingDown size={12} /> {formatNPR(entry.diff)}
                            </span>
                          )}
                        </td>
                        <td style={{ maxWidth: 260, color: "var(--text-secondary)" }}>
                          {entry.remarks || "—"}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, fontSize: 12.5 }}>{entry.enteredBy}</div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {formatDateTime(entry.enteredAt)}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                            {entry.editHistory.length > 0 && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-xs"
                                onClick={() =>
                                  setExpandedHistoryId((cur) => (cur === entry.id ? null : entry.id))
                                }
                              >
                                <History size={12} /> {entry.editHistory.length} edit
                                {entry.editHistory.length > 1 ? "s" : ""}
                              </button>
                            )}
                            <button
                              type="button"
                              className="action-icon-btn edit"
                              title="Edit balance (logged in history)"
                              onClick={() => openEditModal(entry)}
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              className="action-icon-btn delete"
                              title="Delete entry"
                              onClick={async () => {
                                const ok = await confirmAction({
                                  title: "Delete System Balance?",
                                  message: `Delete manual system balance entry for ${formatDisplayDate(entry.date)}?`,
                                  confirmLabel: "Delete",
                                  danger: true,
                                });
                                if (ok) void deleteSystemBalance(entry.id);
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expandedHistoryId === entry.id && entry.editHistory.length > 0 && (
                        <tr>
                          <td colSpan={7} style={{ background: "var(--bg-subtle)", padding: "12px 20px" }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--brand-navy)", marginBottom: 8 }}>
                              Correction / Edit History for {formatDisplayDate(entry.date)}
                            </div>
                            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                              {entry.editHistory.map((h, i) => (
                                <div key={i} style={{ fontSize: 12, color: "var(--text-secondary)", display: "flex", gap: 10, flexWrap: "wrap" }}>
                                  <span className="mono" style={{ color: "var(--text-muted)" }}>
                                    {formatDateTime(h.editedAt)}
                                  </span>
                                  <span>
                                    <strong>{h.editedBy}</strong> changed{" "}
                                    <span className="num">{formatNPR(h.previousAmount)}</span> →{" "}
                                    <strong className="num">{formatNPR(h.newAmount)}</strong>
                                  </span>
                                  <span>— &ldquo;{h.note}&rdquo;</span>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: COMPARISON */}
      {activeTab === "comparison" && (
        <div className="stack-20">
          <div className="three-col-grid">
            <section className="card">
              <div className="card-body">
                <span className="badge badge-teal">Auto-Calculated</span>
                <h3 style={{ margin: "10px 0 4px", fontSize: 15, color: "var(--text-secondary)" }}>
                  Counter Cash Balance ({formatDisplayDate(selectedDate)})
                </h3>
                <div className="num" style={{ fontSize: 28, fontWeight: 800, color: "var(--brand-navy)" }}>
                  {formatNPR(todayCash.expectedClosingCash)}
                </div>
              </div>
            </section>
            <section className="card">
              <div className="card-body">
                <span className="badge badge-blue">Auto-Calculated</span>
                <h3 style={{ margin: "10px 0 4px", fontSize: 15, color: "var(--text-secondary)" }}>
                  Total Bank &amp; eSewa Balance
                </h3>
                <div className="num" style={{ fontSize: 28, fontWeight: 800, color: "var(--brand-navy)" }}>
                  {formatNPR(bankSummary.closingBalance)}
                </div>
              </div>
            </section>
            <section className="card">
              <div className="card-body">
                <span className="badge badge-amber">Manual Daily Entry</span>
                <h3 style={{ margin: "10px 0 4px", fontSize: 15, color: "var(--text-secondary)" }}>
                  Manual System Balance
                </h3>
                <div className="num" style={{ fontSize: 28, fontWeight: 800, color: "var(--brand-navy)" }}>
                  {latestSystemBalance ? formatNPR(latestSystemBalance.amount) : "—"}
                </div>
              </div>
            </section>
          </div>

          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Complete Liquidity Summary</h2>
                <p className="card-subtitle">Cash + Muktinath Bank &amp; Wallets vs Manual System Balance</p>
              </div>
            </div>
            <div className="card-body">
              <div className="formula-box">
                <div className="formula-row">
                  <span>Office Counter Cash ({formatDisplayDate(selectedDate)})</span>
                  <strong className="num">{formatNPR(todayCash.expectedClosingCash)}</strong>
                </div>
                {bankAccountSummaries.map((b) => (
                  <div key={b.account.id} className="formula-row">
                    <span>
                      {b.account.name} ({b.account.accountType})
                    </span>
                    <strong className="num">{formatNPR(b.closingBalance)}</strong>
                  </div>
                ))}
                <div className="formula-row formula-total">
                  <span>Total Calculated Liquid Funds (Cash + Bank/Wallets)</span>
                  <span className="num" style={{ color: "var(--brand-primary)" }}>
                    {formatNPR(combinedCalculated)}
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Add / Edit Bank or eSewa Account Modal */}
      {bankModalOpen && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setBankModalOpen(false)}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 className="card-title">
                  {editingBank ? `Edit ${editingBank.name}` : "Add Bank or eSewa / Digital Wallet"}
                </h2>
                <p className="card-subtitle">
                  Each account gets its own Dr./Cr. ledger and appears across Ticket Entry &amp; Payments
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setBankModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={17} />
              </button>
            </div>

            <form onSubmit={handleBankModalSubmit}>
              <div className="modal-body stack-14">
                {!editingBank && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => {
                        setBankType("eSewa");
                        setBankName("eSewa Business Wallet");
                        setBankBranch("eSewa Merchant");
                      }}
                    >
                      Preset: eSewa
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => {
                        setBankType("Khalti");
                        setBankName("Khalti Business Wallet");
                        setBankBranch("Khalti Merchant");
                      }}
                    >
                      Preset: Khalti
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => {
                        setBankType("Bank");
                        setBankName("Global IME Bank Ltd.");
                        setBankBranch("Nepalgunj Branch");
                      }}
                    >
                      Preset: Bank Account
                    </button>
                  </div>
                )}

                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="bk-name">
                      Bank / Wallet Name <span className="field-req">*</span>
                    </label>
                    <input
                      id="bk-name"
                      type="text"
                      className="input"
                      placeholder="e.g. eSewa Merchant / NIC Asia Bank"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="bk-type">
                      Account Type <span className="field-req">*</span>
                    </label>
                    <select
                      id="bk-type"
                      className="select"
                      value={bankType}
                      onChange={(e) => setBankType(e.target.value as BankAccountType)}
                    >
                      <option value="Bank">Bank Account</option>
                      <option value="eSewa">eSewa Wallet</option>
                      <option value="Khalti">Khalti Wallet</option>
                      <option value="Wallet">Other Digital Wallet</option>
                    </select>
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="bk-num">
                      Account No. / eSewa ID <span className="field-req">*</span>
                    </label>
                    <input
                      id="bk-num"
                      type="text"
                      className="input mono"
                      placeholder="e.g. 9800000000 or 0420..."
                      value={bankNumber}
                      onChange={(e) => setBankNumber(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="bk-branch">
                      Branch / Provider Note
                    </label>
                    <input
                      id="bk-branch"
                      type="text"
                      className="input"
                      placeholder="e.g. Nepalgunj Branch"
                      value={bankBranch}
                      onChange={(e) => setBankBranch(e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="bk-open">
                      Opening Balance (Rs.) <span className="field-req">*</span>
                    </label>
                    <input
                      id="bk-open"
                      type="number"
                      min={0}
                      className="input num"
                      value={bankOpening}
                      onChange={(e) => setBankOpening(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="bk-open-date">
                      Opening Date <span className="field-req">*</span>
                    </label>
                    <DateInput
                      id="bk-open-date"
                      value={bankOpeningDate}
                      onChange={(val) => val && setBankOpeningDate(val)}
                      ariaLabel="Opening Date"
                    />
                  </div>
                </div>

                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={bankIsDefault}
                    onChange={(e) => setBankIsDefault(e.target.checked)}
                  />
                  Set as default bank/wallet account for ticket bookings
                </label>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setBankModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSaving}>
                  <Save size={15} /> {editingBank ? "Save Changes" : "Add Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit System Balance Modal */}
      {editingEntry && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setEditingEntry(null)}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 className="card-title">
                  Edit Manual System Balance — {formatDisplayDate(editingEntry.date)}
                </h2>
                <p className="card-subtitle">
                  Current value: {formatNPR(editingEntry.amount)} · Logged permanently in Edit History
                </p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setEditingEntry(null)}>
                <X size={17} />
              </button>
            </div>
            <form onSubmit={handleEditSave}>
              <div className="modal-body stack-14">
                <div className="field">
                  <label className="field-label" htmlFor="edit-sys-amount">
                    Corrected System Balance (Rs.) <span className="field-req">*</span>
                  </label>
                  <input
                    id="edit-sys-amount"
                    type="number"
                    min={0}
                    className="input num"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="edit-sys-remarks">
                    Remarks
                  </label>
                  <input
                    id="edit-sys-remarks"
                    type="text"
                    className="input"
                    value={editRemarks}
                    onChange={(e) => setEditRemarks(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="edit-sys-reason">
                    Reason for Correction <span className="field-req">*</span>
                  </label>
                  <input
                    id="edit-sys-reason"
                    type="text"
                    className="input"
                    placeholder="e.g. Late voucher synced in accounting system"
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setEditingEntry(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSaving}>
                  Save Correction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record System Balance Modal */}
      {sysModalOpen && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setSysModalOpen(false)}
        >
          <div className="modal-card">
            <div className="modal-header">
              <h2 className="card-title">Record System Balance</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSysModalOpen(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAddSystemBalance}>
              <div className="modal-body stack-14">
                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="sys-date">
                      Date <span className="field-req">*</span>
                    </label>
                    <DateInput
                      id="sys-date"
                      value={sysDate}
                      onChange={(val) => val && setSysDate(val)}
                      ariaLabel="System Balance Date"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="sys-amount">
                      Amount (Rs.) <span className="field-req">*</span>
                    </label>
                    <div className="input-prefix-wrap">
                      <span className="input-prefix">Rs.</span>
                      <input
                        id="sys-amount"
                        type="number"
                        min={0}
                        className="input num"
                        placeholder="0"
                        value={sysAmount}
                        onChange={(e) => setSysAmount(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="sys-remarks">
                    Remarks
                  </label>
                  <input
                    id="sys-remarks"
                    type="text"
                    className="input"
                    placeholder="Optional note"
                    value={sysRemarks}
                    onChange={(e) => setSysRemarks(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSysModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" id="save-sys-balance-btn" className="btn btn-primary" disabled={isSaving}>
                  <Save size={15} /> Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <PrintFooter />
    </div>
  );
}
