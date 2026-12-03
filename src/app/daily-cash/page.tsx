"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Lock,
  PlusCircle,
  Save,
  Vault,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import StaffSelect from "@/components/StaffSelect";
import { formatDateTime, formatDDMMYYYY, formatNPR, formatShortDate } from "@/lib/format";
import { TransactionCategory } from "@/types";

export default function DailyCashPage() {
  const {
    state,
    isSaving,
    selectedDate,
    setSelectedDate,
    knownStaff,
    getDailyCashSummary,
    saveDailyCashClosing,
    addTransaction,
  } = useStore();

  const summary = getDailyCashSummary(selectedDate);
  const syncSignature = `${selectedDate}|${summary.openingCash}|${summary.actualClosingCash ?? ""}|${summary.remarks}`;

  const [lastSyncSig, setLastSyncSig] = useState(syncSignature);
  const [openingCash, setOpeningCash] = useState<string>(String(summary.openingCash));
  const [actualClosing, setActualClosing] = useState<string>(
    summary.actualClosingCash !== null ? String(summary.actualClosingCash) : ""
  );
  const [remarks, setRemarks] = useState<string>(summary.remarks);

  if (lastSyncSig !== syncSignature) {
    setLastSyncSig(syncSignature);
    setOpeningCash(String(summary.openingCash));
    setActualClosing(
      summary.actualClosingCash !== null ? String(summary.actualClosingCash) : ""
    );
    setRemarks(summary.remarks);
  }

  // Inline Quick Cash In / Cash Out with Remarks
  const [cashEntryType, setCashEntryType] = useState<"Cash In" | "Cash Out">("Cash In");
  const [cashCategory, setCashCategory] = useState<TransactionCategory>("Other Income");
  const [cashAmount, setCashAmount] = useState<string>("");
  const [cashRemarks, setCashRemarks] = useState<string>("");
  const [cashPerson, setCashPerson] = useState<string>(knownStaff[0] || "");

  const numericOpening = Math.max(0, Number(openingCash) || 0);
  const expectedClosing = numericOpening + summary.totalCashIn - summary.totalCashOut;
  const numericActual =
    actualClosing.trim() === "" ? null : Math.max(0, Number(actualClosing) || 0);
  const variance = numericActual !== null ? numericActual - expectedClosing : null;

  const handleClosingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveDailyCashClosing({
      date: selectedDate,
      openingCash: numericOpening,
      actualClosingCash: numericActual,
      remarks,
    });
  };

  const handleQuickCashSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(cashAmount);
    if (!amt || amt <= 0 || !cashPerson.trim()) return;
    const ok = await addTransaction({
      date: selectedDate,
      type: cashEntryType,
      category: cashCategory,
      amount: amt,
      remarks: cashRemarks.trim() || `${cashEntryType} — ${cashCategory}`,
      personName: cashPerson.trim(),
    });
    if (ok) {
      setCashAmount("");
      setCashRemarks("");
    }
  };

  // Chronological daily Cash Ledger with running balance!
  const todaysCashLedger = useMemo(() => {
    const txns = state.transactions
      .filter(
        (tx) =>
          tx.date === selectedDate &&
          (tx.type === "Cash In" ||
            tx.type === "Cash Out" ||
            tx.type === "Cash to Bank Transfer")
      )
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    let running = numericOpening;
    const rows = [];
    for (const tx of txns) {
      const dr = tx.type === "Cash In" ? tx.amount : 0;
      const cr = tx.type === "Cash In" ? 0 : tx.amount;
      running = running + dr - cr;
      rows.push({ tx, dr, cr, running });
    }
    return rows;
  }, [state.transactions, selectedDate, numericOpening]);

  const closingHistory = useMemo(() => {
    const dates = Array.from(
      new Set([
        ...state.dailyClosings.map((c) => c.date),
        ...state.transactions
          .filter((tx) => tx.ledger === "Cash" || tx.ledger === "Transfer")
          .map((tx) => tx.date),
      ])
    ).sort((a, b) => b.localeCompare(a));

    return dates.map((d) => getDailyCashSummary(d));
  }, [state.dailyClosings, state.transactions, getDailyCashSummary]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Daily Opening / Closing Cash</h1>
          <p className="page-subtitle">
            Single Office Counter cash book &amp; physical reconciliation for{" "}
            <strong>{formatShortDate(selectedDate)}</strong>
          </p>
        </div>
        <div className="page-actions">
          <label className="topbar-date-wrap">
            <span style={{ fontWeight: 600 }}>Business Date:</span>
            <input
              type="date"
              className="topbar-date-input"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            />
          </label>
        </div>
      </div>

      <div className="two-col-grid" style={{ marginBottom: 22 }}>
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge navy">
                <Lock size={18} />
              </div>
              <div>
                <h2 className="card-title">
                  Cash Reconciliation — {formatDDMMYYYY(selectedDate)}
                </h2>
                <p className="card-subtitle">
                  Expected Closing Cash = Opening Cash + Cash In (Dr.) − Cash Out (Cr.)
                </p>
              </div>
            </div>
            <span className={`badge ${summary.isClosed ? "badge-green" : "badge-amber"}`}>
              {summary.isClosed ? "Closed" : "Open Day"}
            </span>
          </div>

          <div className="card-body">
            <form onSubmit={handleClosingSubmit} className="stack-14">
              <div className="formula-box">
                <div className="formula-row">
                  <span>Opening Cash (Previous Day B/F)</span>
                  <strong className="num">{formatNPR(numericOpening)}</strong>
                </div>
                <div className="formula-row">
                  <span>+ Ticket Sales (Cash Dr.)</span>
                  <strong className="num" style={{ color: "var(--green-text)" }}>
                    +{formatNPR(summary.ticketCashIn)}
                  </strong>
                </div>
                <div className="formula-row">
                  <span>+ Other Cash Received (Dr.)</span>
                  <strong className="num" style={{ color: "var(--green-text)" }}>
                    +{formatNPR(summary.otherCashIn)}
                  </strong>
                </div>
                <div className="formula-row">
                  <span>− Cash Out Expenses / Refunds (Cr.)</span>
                  <strong className="num" style={{ color: "var(--red-text)" }}>
                    −{formatNPR(summary.expenseCashOut)}
                  </strong>
                </div>
                <div className="formula-row">
                  <span>− Cash Deposited to Bank / eSewa (Contra Cr.)</span>
                  <strong className="num" style={{ color: "var(--teal-text)" }}>
                    −{formatNPR(summary.cashToBankTransfer)}
                  </strong>
                </div>
                <div className="formula-row formula-total">
                  <span>Expected Closing Cash (C/F)</span>
                  <span className="num" style={{ color: "var(--brand-primary)", fontSize: 18 }}>
                    {formatNPR(expectedClosing)}
                  </span>
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="dc-opening">
                    Opening Cash (Rs.)
                  </label>
                  <div className="input-prefix-wrap">
                    <span className="input-prefix">Rs.</span>
                    <input
                      id="dc-opening"
                      type="number"
                      min={0}
                      className="input num"
                      value={openingCash}
                      onChange={(e) => setOpeningCash(e.target.value)}
                    />
                  </div>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="dc-actual">
                    Actual Physical Cash Counted (Rs.)
                  </label>
                  <div className="input-prefix-wrap">
                    <span className="input-prefix">Rs.</span>
                    <input
                      id="dc-actual"
                      type="number"
                      min={0}
                      className="input num"
                      placeholder="Count cash at EOD"
                      value={actualClosing}
                      onChange={(e) => setActualClosing(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {variance !== null && (
                <div
                  className={`callout ${
                    variance === 0
                      ? "callout-success"
                      : variance < 0
                      ? "callout-danger"
                      : "callout-warning"
                  }`}
                >
                  {variance === 0 ? (
                    <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                  ) : (
                    <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                  )}
                  <div>
                    {variance === 0 ? (
                      <>
                        <strong>Exact Cash Match!</strong> Physical cash ({formatNPR(numericActual!)})
                        matches expected closing cash ({formatNPR(expectedClosing)}).
                      </>
                    ) : variance < 0 ? (
                      <>
                        <strong>Cash Short by {formatNPR(Math.abs(variance))}!</strong> Expected{" "}
                        {formatNPR(expectedClosing)}, actual counted is {formatNPR(numericActual!)}.
                      </>
                    ) : (
                      <>
                        <strong>Cash Excess by {formatNPR(variance)}!</strong> Expected{" "}
                        {formatNPR(expectedClosing)}, actual counted is {formatNPR(numericActual!)}.
                      </>
                    )}
                  </div>
                </div>
              )}

              <div className="field">
                <label className="field-label" htmlFor="dc-remarks">
                  Closing Remarks / Variance Explanation
                </label>
                <input
                  id="dc-remarks"
                  type="text"
                  className="input"
                  placeholder="e.g. Physical cash verified at counter"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {summary.closedBy
                    ? `Saved by ${summary.closedBy} · ${formatDateTime(summary.closedAt ?? "")}`
                    : "Saving actual count marks this business day closed."}
                </span>
                <button type="submit" id="save-daily-closing-btn" className="btn btn-primary" disabled={isSaving}>
                  <Save size={15} /> Save Reconciliation
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Inline Cash In / Cash Out */}
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge green">
                <Vault size={18} />
              </div>
              <div>
                <h2 className="card-title">Cash In / Cash Out with Remarks</h2>
                <p className="card-subtitle">
                  Post direct counter cash voucher for {formatDDMMYYYY(selectedDate)}
                </p>
              </div>
            </div>
          </div>

          <div className="card-body">
            <form onSubmit={handleQuickCashSubmit} className="stack-14">
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-btn ${cashEntryType === "Cash In" ? "active green" : ""}`}
                  onClick={() => {
                    setCashEntryType("Cash In");
                    setCashCategory("Other Income");
                  }}
                >
                  <ArrowDownLeft size={14} /> Cash In (Dr.)
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${cashEntryType === "Cash Out" ? "active red" : ""}`}
                  onClick={() => {
                    setCashEntryType("Cash Out");
                    setCashCategory("Office Expense");
                  }}
                >
                  <ArrowUpRight size={14} /> Cash Out (Cr.)
                </button>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="qc-amount">
                    Amount (Rs.) <span className="field-req">*</span>
                  </label>
                  <div className="input-prefix-wrap">
                    <span className="input-prefix">Rs.</span>
                    <input
                      id="qc-amount"
                      type="number"
                      min={1}
                      className="input num"
                      placeholder="5000"
                      value={cashAmount}
                      onChange={(e) => setCashAmount(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="qc-category">
                    Category
                  </label>
                  <select
                    id="qc-category"
                    className="select"
                    value={cashCategory}
                    onChange={(e) => setCashCategory(e.target.value as TransactionCategory)}
                  >
                    {cashEntryType === "Cash In" ? (
                      <>
                        <option value="Other Income">Other Income</option>
                        <option value="Ticket Payment">Additional Ticket Payment</option>
                      </>
                    ) : (
                      <>
                        <option value="Office Expense">Office Expense</option>
                        <option value="Fuel Expense">Fuel Expense</option>
                        <option value="Vehicle Expense">Vehicle Maintenance</option>
                        <option value="Employee Salary">Employee Expense / Salary</option>
                        <option value="Customer Refund">Customer Refund</option>
                        <option value="Other Expense">Other Expense</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="qc-remarks">
                  Particulars / Remarks <span className="field-req">*</span>
                </label>
                <input
                  id="qc-remarks"
                  type="text"
                  className="input"
                  placeholder={
                    cashEntryType === "Cash In"
                      ? "e.g. Safari commission / extra cash payment received"
                      : "e.g. Office electricity bill / Driver fuel advance"
                  }
                  value={cashRemarks}
                  onChange={(e) => setCashRemarks(e.target.value)}
                  required
                />
              </div>

              <StaffSelect
                id="qc-person"
                label="Received / Paid By"
                value={cashPerson}
                onChange={setCashPerson}
                required
              />

              <div className="txn-preview-card">
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)" }}>
                    Cash Voucher Preview
                  </div>
                  <div style={{ fontSize: 14.5, fontWeight: 800, color: "var(--brand-navy)", marginTop: 2 }}>
                    {cashEntryType} · {formatNPR(Number(cashAmount) || 0)}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    {cashRemarks.trim() || "Remarks preview"} · {cashPerson || "Select staff"}
                  </div>
                </div>
                <button
                  type="submit"
                  className={`btn ${cashEntryType === "Cash In" ? "btn-success" : "btn-danger"} btn-sm`}
                  disabled={isSaving}
                >
                  <PlusCircle size={14} /> Post {cashEntryType}
                </button>
              </div>
            </form>
          </div>
        </section>
      </div>

      {/* Today's Cash Book in Authentic Ledger Style */}
      <section className="card" style={{ marginBottom: 22 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Daily Cash Book Ledger — {formatDDMMYYYY(selectedDate)}
            </h2>
            <p className="card-subtitle">
              Running office counter cash balance from Opening B/F to Expected Closing C/F
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Vch No.</th>
                <th>Type</th>
                <th>Particulars / Remarks</th>
                <th>Person</th>
                <th className="num">Cash In / Dr. (Rs.)</th>
                <th className="num">Cash Out / Cr. (Rs.)</th>
                <th className="num">Cash Balance (Rs.)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="ledger-opening-row">
                <td className="mono">B/F</td>
                <td>Opening</td>
                <td>Opening Cash Brought Forward</td>
                <td>Counter</td>
                <td className="ledger-dr">—</td>
                <td className="ledger-cr">—</td>
                <td className="ledger-bal">{formatNPR(numericOpening)}</td>
              </tr>
              {todaysCashLedger.map(({ tx, dr, cr, running }) => (
                <tr key={tx.id}>
                  <td className="mono" style={{ fontSize: 12 }}>{tx.voucherNo}</td>
                  <td>
                    <span
                      className={`badge ${
                        tx.type === "Cash In"
                          ? "badge-green"
                          : tx.type === "Cash to Bank Transfer"
                          ? "badge-teal"
                          : "badge-red"
                      }`}
                    >
                      {tx.type}
                    </span>
                  </td>
                  <td>{tx.remarks}</td>
                  <td>{tx.personName}</td>
                  <td className="ledger-dr">{dr > 0 ? formatNPR(dr, false) : "—"}</td>
                  <td className="ledger-cr">{cr > 0 ? formatNPR(cr, false) : "—"}</td>
                  <td className="ledger-bal">{formatNPR(running)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="ledger-closing-row">
                <td colSpan={4}>Expected Closing Cash Carried Forward (C/F)</td>
                <td className="ledger-dr">{formatNPR(summary.totalCashIn, false)}</td>
                <td className="ledger-cr">{formatNPR(summary.totalCashOut, false)}</td>
                <td className="ledger-bal">{formatNPR(expectedClosing)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Multi-Day Closing History */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Opening / Closing Reconciliation History</h2>
            <p className="card-subtitle">Click any date row to inspect its cash book</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th className="num">Opening Cash</th>
                <th className="num">Cash In (Dr.)</th>
                <th className="num">Cash Out (Cr.)</th>
                <th className="num">Expected Closing</th>
                <th className="num">Actual Count</th>
                <th>Variance / Status</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {closingHistory.length === 0 ? (
                <tr>
                  <td colSpan={8} className="empty-state">
                    No cash closing history yet. Save your opening cash or first cash transaction above.
                  </td>
                </tr>
              ) : (
                closingHistory.map((day) => (
                <tr
                  key={day.date}
                  style={{
                    cursor: "pointer",
                    background: day.date === selectedDate ? "#f0f6ff" : undefined,
                  }}
                  onClick={() => setSelectedDate(day.date)}
                >
                  <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                    {formatDDMMYYYY(day.date)}
                  </td>
                  <td className="num">{formatNPR(day.openingCash)}</td>
                  <td className="num" style={{ color: "var(--green-text)", fontWeight: 600 }}>
                    +{formatNPR(day.totalCashIn)}
                  </td>
                  <td className="num" style={{ color: "var(--red-text)", fontWeight: 600 }}>
                    −{formatNPR(day.totalCashOut)}
                  </td>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {formatNPR(day.expectedClosingCash)}
                  </td>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {day.actualClosingCash !== null ? formatNPR(day.actualClosingCash) : "—"}
                  </td>
                  <td>
                    {day.variance === null ? (
                      <span className="badge badge-amber">Pending Count</span>
                    ) : day.variance === 0 ? (
                      <span className="badge badge-green">Balanced</span>
                    ) : day.variance < 0 ? (
                      <span className="badge badge-red">
                        Short {formatNPR(Math.abs(day.variance))}
                      </span>
                    ) : (
                      <span className="badge badge-blue">
                        Excess +{formatNPR(day.variance)}
                      </span>
                    )}
                  </td>
                  <td style={{ color: "var(--text-secondary)", maxWidth: 240 }}>
                    {day.remarks || "—"}
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
