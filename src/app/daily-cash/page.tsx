"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Lock,
  PlusCircle,
  Printer,
  Save,
  Unlock,
  Vault,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import StaffSelect from "@/components/StaffSelect";
import DateInput from "@/components/DateInput";
import { PrintFooter, PrintLetterhead } from "@/components/PrintHeader";
import { formatDateTime, formatNameInitials, formatNPR, formatUpdatedTime } from "@/lib/format";
import { TransactionCategory } from "@/types";

export default function DailyCashPage() {
  const {
    state,
    isSaving,
    selectedDate,
    setSelectedDate,
    formatDisplayDate,
    knownStaff,
    getDailyCashSummary,
    saveDailyCashClosing,
    toggleCashDayLock,
    addTransaction,
    confirmAction,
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

  // Modals
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);

  // Cash Voucher Modal State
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
    const ok = await saveDailyCashClosing({
      date: selectedDate,
      openingCash: numericOpening,
      actualClosingCash: numericActual,
      remarks,
    });
    if (ok) setCloseModalOpen(false);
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
      setVoucherModalOpen(false);
    }
  };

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

    let running = summary.openingCash;
    const rows = [];
    for (const tx of txns) {
      const dr = tx.type === "Cash In" ? tx.amount : 0;
      const cr = tx.type === "Cash In" ? 0 : tx.amount;
      running = running + dr - cr;
      rows.push({ tx, dr, cr, running });
    }
    return rows;
  }, [state.transactions, selectedDate, summary.openingCash]);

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

  const statusBadge = !summary.isClosed
    ? { cls: "badge-amber", label: "Open" }
    : summary.variance === 0
    ? { cls: "badge-green", label: "Balanced" }
    : (summary.variance ?? 0) < 0
    ? { cls: "badge-red", label: `Short ${formatNPR(Math.abs(summary.variance ?? 0))}` }
    : { cls: "badge-blue", label: `Excess +${formatNPR(summary.variance ?? 0)}` };

  return (
    <div>
      <PrintLetterhead
        title="Daily Cash Book & Closing"
        subtitle={`Date: ${formatDisplayDate(selectedDate)}`}
        metaRight={[
          { label: "Expected", value: formatNPR(summary.expectedClosingCash) },
          {
            label: "Actual",
            value:
              summary.actualClosingCash !== null
                ? formatNPR(summary.actualClosingCash)
                : "Pending",
          },
          { label: "Status", value: statusBadge.label },
        ]}
      />

      <div className="page-header">
        <div>
          <h1 className="page-title">Daily Cash</h1>
          <p className="page-subtitle">{formatDisplayDate(selectedDate)}</p>
        </div>
        <div className="page-actions">
          <DateInput
            value={selectedDate}
            onChange={(val) => val && setSelectedDate(val)}
            ariaLabel="Business date"
            compact
            alignRight
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm no-print"
            onClick={() => window.print()}
          >
            <Printer size={14} /> Print
          </button>
          {summary.isLocked ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isSaving}
              onClick={async () => {
                const ok = await confirmAction({
                  title: "Unlock Cash Day?",
                  message: `Allow editing or adding cash vouchers for ${formatDisplayDate(selectedDate)}?`,
                  confirmLabel: "Unlock",
                });
                if (ok) void toggleCashDayLock(selectedDate, false);
              }}
            >
              <Unlock size={14} /> Unlock Day
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setVoucherModalOpen(true)}
            >
              <PlusCircle size={14} /> Cash Voucher
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setCloseModalOpen(true)}
          >
            <Lock size={14} /> {summary.isClosed ? "Edit Closing" : "Close Day"}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-icon blue">
            <Vault size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Opening Cash</div>
            <div className="kpi-value">{formatNPR(summary.openingCash)}</div>
            <div className="kpi-meta">Brought forward</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon green">
            <ArrowDownLeft size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Cash In (Dr.)</div>
            <div className="kpi-value">{formatNPR(summary.totalCashIn)}</div>
            <div className="kpi-meta">Tickets {formatNPR(summary.ticketCashIn)}</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon red">
            <ArrowUpRight size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Cash Out (Cr.)</div>
            <div className="kpi-value">{formatNPR(summary.totalCashOut)}</div>
            <div className="kpi-meta">To Bank {formatNPR(summary.cashToBankTransfer)}</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon teal">
            <Lock size={21} />
          </div>
          <div className="kpi-body">
            <div className="kpi-label">Expected Closing</div>
            <div className="kpi-value">{formatNPR(summary.expectedClosingCash)}</div>
            <div className="kpi-meta">
              <span className={`badge ${statusBadge.cls}`} style={{ padding: "1px 7px", fontSize: 10.5 }}>
                {statusBadge.label}
              </span>
              {summary.actualClosingCash !== null && (
                <span>Actual {formatNPR(summary.actualClosingCash)}</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Today's Cash Book Ledger */}
      <section className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <div className="card-title-group">
            <h2 className="card-title">Cash Book — {formatDisplayDate(selectedDate)}</h2>
            <span className={`badge ${statusBadge.cls}`}>{statusBadge.label}</span>
            {summary.isLocked && (
              <span className="badge badge-neutral">
                <Lock size={11} /> Locked
              </span>
            )}
          </div>
          {summary.closedBy && (
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {summary.closedBy} · {formatDateTime(summary.closedAt ?? "")}
            </span>
          )}
        </div>
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Updated</th>
                <th>Type</th>
                <th>Particulars</th>
                <th>Staff</th>
                <th className="num">Dr. (Rs.)</th>
                <th className="num">Cr. (Rs.)</th>
                <th className="num">Balance (Rs.)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="ledger-opening-row">
                <td>—</td>
                <td>Opening</td>
                <td>Opening Cash Brought Forward</td>
                <td>—</td>
                <td className="ledger-dr">—</td>
                <td className="ledger-cr">—</td>
                <td className="ledger-bal">{formatNPR(summary.openingCash)}</td>
              </tr>
              {todaysCashLedger.map(({ tx, dr, cr, running }) => (
                <tr key={tx.id}>
                  <td
                    className="mono"
                    style={{ whiteSpace: "nowrap", fontSize: 11.5, color: "var(--text-muted)" }}
                    title={formatDateTime(tx.updatedAt || tx.createdAt)}
                  >
                    {formatUpdatedTime(tx.updatedAt || tx.createdAt)}
                  </td>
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
                  <td
                    className="mono"
                    style={{ fontWeight: 600, whiteSpace: "nowrap" }}
                    title={tx.isAutoGenerated ? tx.recordedBy : tx.personName}
                  >
                    {formatNameInitials(tx.isAutoGenerated ? tx.recordedBy : tx.personName)}
                  </td>
                  <td className="ledger-dr">{dr > 0 ? formatNPR(dr, false) : "—"}</td>
                  <td className="ledger-cr">{cr > 0 ? formatNPR(cr, false) : "—"}</td>
                  <td className="ledger-bal">{formatNPR(running)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="ledger-closing-row">
                <td colSpan={4}>Expected Closing (C/F)</td>
                <td className="ledger-dr">{formatNPR(summary.totalCashIn, false)}</td>
                <td className="ledger-cr">{formatNPR(summary.totalCashOut, false)}</td>
                <td className="ledger-bal">{formatNPR(summary.expectedClosingCash)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Multi-Day Closing History */}
      <section className="card no-print">
        <div className="card-header">
          <h2 className="card-title">Closing History</h2>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th className="num">Opening</th>
                <th className="num">Cash In</th>
                <th className="num">Cash Out</th>
                <th className="num">Expected</th>
                <th className="num">Actual</th>
                <th>Status</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {closingHistory.length === 0 ? (
                <tr>
                  <td colSpan={8} className="empty-state">
                    No closing history
                  </td>
                </tr>
              ) : (
                closingHistory.map((day) => (
                  <tr
                    key={day.date}
                    style={{
                      cursor: "pointer",
                      background: day.date === selectedDate ? "var(--brand-primary-soft)" : undefined,
                    }}
                    onClick={() => setSelectedDate(day.date)}
                  >
                    <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                      {formatDisplayDate(day.date)}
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
                        <span className="badge badge-amber">Open</span>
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
                    <td style={{ color: "var(--text-secondary)", maxWidth: 220 }}>
                      {day.remarks || "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Reconcile / Close Day Modal */}
      {closeModalOpen && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setCloseModalOpen(false)}
        >
          <div className="modal-card">
            <div className="modal-header">
              <h2 className="card-title">Cash Reconciliation — {formatDisplayDate(selectedDate)}</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setCloseModalOpen(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleClosingSubmit}>
              <div className="modal-body stack-14">
                <div className="formula-box">
                  <div className="formula-row">
                    <span>Opening Cash</span>
                    <strong className="num">{formatNPR(numericOpening)}</strong>
                  </div>
                  <div className="formula-row">
                    <span>Ticket Cash In</span>
                    <strong className="num" style={{ color: "var(--green-text)" }}>
                      +{formatNPR(summary.ticketCashIn)}
                    </strong>
                  </div>
                  {summary.otherCashIn > 0 && (
                    <div className="formula-row">
                      <span>Other Cash In</span>
                      <strong className="num" style={{ color: "var(--green-text)" }}>
                        +{formatNPR(summary.otherCashIn)}
                      </strong>
                    </div>
                  )}
                  <div className="formula-row">
                    <span>Expenses &amp; Refunds</span>
                    <strong className="num" style={{ color: "var(--red-text)" }}>
                      −{formatNPR(summary.expenseCashOut)}
                    </strong>
                  </div>
                  <div className="formula-row">
                    <span>Cash to Bank</span>
                    <strong className="num" style={{ color: "var(--teal-text)" }}>
                      −{formatNPR(summary.cashToBankTransfer)}
                    </strong>
                  </div>
                  <div className="formula-row formula-total">
                    <span>Expected Closing</span>
                    <span className="num" style={{ color: "var(--brand-primary)" }}>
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
                      Actual Count (Rs.)
                    </label>
                    <div className="input-prefix-wrap">
                      <span className="input-prefix">Rs.</span>
                      <input
                        id="dc-actual"
                        type="number"
                        min={0}
                        className="input num"
                        placeholder="Physical count"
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
                      <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                    ) : (
                      <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                    )}
                    <div>
                      {variance === 0
                        ? "Exact match"
                        : variance < 0
                        ? `Short by ${formatNPR(Math.abs(variance))}`
                        : `Excess by ${formatNPR(variance)}`}
                    </div>
                  </div>
                )}

                <div className="field">
                  <label className="field-label" htmlFor="dc-remarks">
                    Remarks
                  </label>
                  <input
                    id="dc-remarks"
                    type="text"
                    className="input"
                    placeholder="Optional note"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setCloseModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" id="save-daily-closing-btn" className="btn btn-primary" disabled={isSaving}>
                  <Save size={15} /> Save Closing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cash Voucher Modal */}
      {voucherModalOpen && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setVoucherModalOpen(false)}
        >
          <div className="modal-card">
            <div className="modal-header">
              <h2 className="card-title">Cash Voucher — {formatDisplayDate(selectedDate)}</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setVoucherModalOpen(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleQuickCashSubmit}>
              <div className="modal-body stack-14">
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
                        placeholder="0"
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
                          <option value="Ticket Payment">Ticket Payment</option>
                        </>
                      ) : (
                        <>
                          <option value="Office Expense">Office Expense</option>
                          <option value="Fuel Expense">Fuel Expense</option>
                          <option value="Vehicle Expense">Vehicle Expense</option>
                          <option value="Employee Salary">Employee Salary</option>
                          <option value="Customer Refund">Customer Refund</option>
                          <option value="Other Expense">Other Expense</option>
                        </>
                      )}
                    </select>
                  </div>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="qc-remarks">
                    Particulars <span className="field-req">*</span>
                  </label>
                  <input
                    id="qc-remarks"
                    type="text"
                    className="input"
                    placeholder="Description"
                    value={cashRemarks}
                    onChange={(e) => setCashRemarks(e.target.value)}
                    required
                  />
                </div>

                <StaffSelect
                  id="qc-person"
                  label="Staff"
                  value={cashPerson}
                  onChange={setCashPerson}
                  required
                />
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
                  className={`btn ${cashEntryType === "Cash In" ? "btn-success" : "btn-danger"}`}
                  disabled={isSaving}
                >
                  <PlusCircle size={14} /> Post {cashEntryType}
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
