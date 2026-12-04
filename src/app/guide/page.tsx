"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Keyboard,
  Landmark,
  LayoutDashboard,
  Lock,
  Moon,
  Rocket,
  ShieldCheck,
  Sparkles,
  Ticket,
  Vault,
} from "lucide-react";

type GuideSection =
  | "all"
  | "start"
  | "tickets"
  | "payments"
  | "ledger"
  | "cash"
  | "balances"
  | "reports";

const SECTION_TABS: Array<{ id: GuideSection; label: string }> = [
  { id: "all", label: "Everything" },
  { id: "start", label: "1. First Setup" },
  { id: "tickets", label: "2. Tickets" },
  { id: "payments", label: "3. Payments" },
  { id: "ledger", label: "4. Ledger" },
  { id: "cash", label: "5. Daily Cash" },
  { id: "balances", label: "6. Banks" },
  { id: "reports", label: "7. Reports" },
];

export default function UserGuidePage() {
  const [section, setSection] = useState<GuideSection>("all");

  const show = (id: Exclude<GuideSection, "all">) =>
    section === "all" || section === id;

  return (
    <div className="stack-20">
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">How to Use This App</h1>
          <p className="page-subtitle">
            Simple step-by-step guide — no confusing accounting jargon.
          </p>
        </div>
        <div className="page-actions">
          <Link href="/" className="btn btn-secondary btn-sm">
            <LayoutDashboard size={14} /> Dashboard
          </Link>
          <Link href="/tickets?tab=entry" className="btn btn-primary btn-sm">
            <Ticket size={14} /> Book a Ticket
          </Link>
        </div>
      </div>

      {/* Section Filter Tabs */}
      <div className="tabs-bar" role="tablist" aria-label="Guide topics">
        {SECTION_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={section === t.id}
            className={`tab-btn ${section === t.id ? "active" : ""}`}
            onClick={() => setSection(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Daily Routine Cheat Sheet (Always visible on "Everything") */}
      {section === "all" && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge">
                <Rocket size={17} />
              </div>
              <h2 className="card-title">Your Daily 4-Step Routine</h2>
            </div>
          </div>
          <div className="card-body">
            <div className="form-grid-4">
              <div className="dash-metric-tile">
                <div className="dash-metric-label">1. Morning</div>
                <div style={{ fontWeight: 700, fontSize: 13.5, marginTop: 4, color: "var(--brand-navy)" }}>
                  Check Opening Cash
                </div>
                <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                  Open <strong>Daily Cash</strong>. Yesterday&apos;s closing cash carries forward automatically.
                </p>
              </div>
              <div className="dash-metric-tile">
                <div className="dash-metric-label">2. All Day</div>
                <div style={{ fontWeight: 700, fontSize: 13.5, marginTop: 4, color: "var(--brand-navy)" }}>
                  Enter Tickets &amp; Expenses
                </div>
                <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                  Record tickets in <strong>Tickets</strong> and fuel/office expenses in <strong>Ledger</strong>.
                </p>
              </div>
              <div className="dash-metric-tile">
                <div className="dash-metric-label">3. Evening</div>
                <div style={{ fontWeight: 700, fontSize: 13.5, marginTop: 4, color: "var(--brand-navy)" }}>
                  Count &amp; Lock Cash
                </div>
                <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                  Count physical money in the drawer, click <strong>Close Day</strong> in Daily Cash, and lock it.
                </p>
              </div>
              <div className="dash-metric-tile">
                <div className="dash-metric-label">4. Weekly</div>
                <div style={{ fontWeight: 700, fontSize: 13.5, marginTop: 4, color: "var(--brand-navy)" }}>
                  Download Backup
                </div>
                <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                  Go to <strong>Reports → Audit &amp; Backup</strong> and click <strong>Export JSON Backup</strong>.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 1. FIRST SETUP & TOPBAR */}
      {show("start") && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge navy">
                <Sparkles size={17} />
              </div>
              <h2 className="card-title">1. First-Time Setup &amp; Useful Buttons</h2>
            </div>
            <Link href="/tickets?tab=locations" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
              Open Setup <ArrowRight size={14} />
            </Link>
          </div>
          <div className="card-body stack-14">
            <div className="two-col-grid">
              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--brand-navy)", marginBottom: 8 }}>
                  Do these 3 things once when starting
                </div>
                <ol style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 8, fontSize: 13, color: "var(--text-secondary)" }}>
                  <li>
                    <strong>Add Cities / Routes:</strong> Go to <strong>Tickets → Routes</strong> and add your cities (e.g., Nepalgunj, Kathmandu, Pokhara). You can edit or remove them anytime.
                  </li>
                  <li>
                    <strong>Add Your Team:</strong> Go to <strong>Tickets → Staff</strong> and add everyone who books tickets or collects money. Their names show up in dropdowns so you know who handled each ticket.
                  </li>
                  <li>
                    <strong>Set Company Info:</strong> Click your name in the top-right corner → <strong>Company Settings</strong> to save your company name, address, phone, and PAN number. This prints automatically on customer receipts.
                  </li>
                </ol>
              </div>

              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--brand-navy)", marginBottom: 8 }}>
                  Handy buttons in the Top Bar
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 9, fontSize: 13, color: "var(--text-secondary)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Keyboard size={15} color="var(--brand-primary)" />
                    <span><strong>Ctrl + K:</strong> Instant search for any ticket number, passenger name, or voucher from any page.</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Moon size={15} color="var(--brand-primary)" />
                    <span><strong>Moon / Sun Icon:</strong> Switch between Light Mode and Dark Mode (great for evening shifts).</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <BookOpen size={15} color="var(--brand-primary)" />
                    <span><strong>AD / BS Button:</strong> Switch dates across the entire app between English (AD) and Nepali Bikram Sambat (BS).</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2. TICKETS */}
      {show("tickets") && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge">
                <Ticket size={17} />
              </div>
              <h2 className="card-title">2. How to Book, Edit &amp; Paste Tickets</h2>
            </div>
            <Link href="/tickets?tab=entry" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
              Go to Tickets <ArrowRight size={14} />
            </Link>
          </div>
          <div className="card-body stack-14">
            <div className="two-col-grid">
              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--brand-navy)", marginBottom: 8 }}>
                  Fastest way to book a ticket (5 seconds)
                </div>
                <ol style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 7, fontSize: 13, color: "var(--text-secondary)" }}>
                  <li>Click <strong>+ New Ticket</strong> at the top.</li>
                  <li>Type the <strong>Passenger Name</strong> (and phone if you have it). The Ticket No. is auto-generated for you.</li>
                  <li>Click a <strong>Quick Route</strong> chip (like <em>Nepalgunj → Kathmandu · 1,800</em>) — it fills From, To, and Fare in 1 click!</li>
                  <li>Pick Status (<strong>Paid</strong>, <strong>Pending</strong>, <strong>Partial</strong>, or <strong>Refund</strong>) and Method (<strong>Cash</strong>, <strong>Bank</strong>, <strong>QR</strong>, or <strong>eSewa</strong>).</li>
                  <li>Hit <strong>Save &amp; Next</strong> (or press <strong>Ctrl + Enter</strong>) to immediately book the next ticket, or <strong>Save &amp; List</strong> when done.</li>
                </ol>
              </div>

              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--brand-navy)", marginBottom: 8 }}>
                  What each Payment Status does automatically
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13, color: "var(--text-secondary)" }}>
                  <div><span className="badge badge-paid">Paid</span> Adds the full fare straight into Cash or your chosen Bank/eSewa ledger.</div>
                  <div><span className="badge badge-pending">Pending</span> Saves the ticket as unpaid (Rs. 0 added to Cash/Bank until you collect it later).</div>
                  <div><span className="badge badge-partial">Partially Paid</span> Adds ONLY the partial amount paid today, and tracks the remaining due.</div>
                  <div><span className="badge badge-red">Refund</span> Takes the refund amount out of Cash or Bank so your balances stay accurate.</div>
                </div>
              </div>
            </div>

            <div className="callout callout-info">
              <Sparkles size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                <strong>Tip:</strong> Made a mistake? Click the <strong>green pencil (Edit)</strong> icon on any ticket in the list to fix it right in a popup. Need to enter 20+ tickets from Excel? Use the <strong>Bulk Paste</strong> tab!
              </span>
            </div>
          </div>
        </section>
      )}

      {/* 3. PAYMENTS & CREDIT AGING */}
      {show("payments") && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge amber">
                <CreditCard size={17} />
              </div>
              <h2 className="card-title">3. Collecting Due Money &amp; Giving Refunds</h2>
            </div>
            <Link href="/payments" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
              Go to Payments <ArrowRight size={14} />
            </Link>
          </div>
          <div className="card-body stack-14">
            <div className="two-col-grid">
              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--brand-navy)", marginBottom: 8 }}>
                  Example: Passenger pays in 2 parts
                </div>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                  Suppose a ticket costs <strong>Rs. 2,000</strong>. Today the customer pays <strong>Rs. 1,000 in Cash</strong> (status: Partially Paid). Tomorrow they send the remaining <strong>Rs. 1,000 via eSewa</strong>.<br />
                  Just open <strong>Payments</strong>, click <strong>Collect</strong> on their ticket, choose eSewa, and confirm. The app posts <em>only</em> the new Rs. 1,000 to eSewa and flips the ticket to <strong>Paid</strong>. Zero double-counting!
                </p>
              </div>
              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--brand-navy)", marginBottom: 8 }}>
                  Credit Aging (Who owes you money?)
                </div>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                  Click the <strong>Credit Aging</strong> tab in Payments to see every customer or agent who still owes money, grouped by how long it&apos;s been overdue: <strong>0–7 Days</strong>, <strong>8–30 Days</strong>, or <strong>30+ Days</strong> (red). Click <strong>Collect</strong> right next to their name to settle it.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4. COMBINED LEDGER */}
      {show("ledger") && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge green">
                <ArrowLeftRight size={17} />
              </div>
              <h2 className="card-title">4. Combined Ledger (Dr. / Cr. Explained Simply)</h2>
            </div>
            <Link href="/transactions" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
              Go to Ledger <ArrowRight size={14} />
            </Link>
          </div>
          <div className="card-body stack-14">
            <div className="two-col-grid">
              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--green-text)", marginBottom: 4 }}>
                  Dr. = Money Coming IN (+)
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
                  All ticket payments (Cash, Bank, QR, eSewa) and extra income go into one combined ledger. Your balance goes <strong>UP</strong>.
                </p>
              </div>
              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--red-text)", marginBottom: 4 }}>
                  Cr. = Money Going OUT (−)
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
                  Fuel, rent, salary, office expenses, or customer refunds. Your balance goes <strong>DOWN</strong>.
                </p>
              </div>
            </div>

            <div className="callout callout-success">
              <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                Click <strong>+ New Voucher</strong> in the top-right to record Money In or Money Out (like fuel or office bills). Manual vouchers have <strong>Edit</strong> and <strong>Delete</strong> buttons; ticket vouchers say <strong>Auto</strong> (edit the ticket to change them).
              </span>
            </div>
          </div>
        </section>
      )}

      {/* 5. DAILY CASH CLOSING */}
      {show("cash") && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge navy">
                <Vault size={17} />
              </div>
              <h2 className="card-title">5. Daily Cash Closing &amp; Locking</h2>
            </div>
            <Link href="/daily-cash" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
              Go to Daily Cash <ArrowRight size={14} />
            </Link>
          </div>
          <div className="card-body stack-14">
            <div className="two-col-grid">
              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--brand-navy)", marginBottom: 8 }}>
                  How End-of-Day Cash Count Works
                </div>
                <ol style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 7, fontSize: 13, color: "var(--text-secondary)" }}>
                  <li>At closing time, open <strong>Daily Cash</strong> and check <strong>Expected Closing</strong> (Opening + Cash In − Cash Out).</li>
                  <li>Count the actual paper notes in your cash drawer.</li>
                  <li>Click <strong>Close Day</strong>, type the actual amount you counted, and click <strong>Save Closing</strong>.</li>
                  <li>If both numbers match, you get a green <strong>Balanced</strong> badge! If not, it tells you the exact <strong>Short</strong> or <strong>Excess</strong> amount.</li>
                </ol>
              </div>
              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--brand-navy)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                  <Lock size={15} color="var(--brand-primary)" /> Why Does the Day Lock?
                </div>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                  Once you save a closing count, that day&apos;s cash book gets a <strong>Locked</strong> badge so nobody can accidentally add, edit, or delete cash entries on a date you already counted.<br />
                  Need to fix an honest mistake later? Just click <strong>Unlock Day</strong> at the top, make your fix, and close it again. Every lock/unlock is recorded in the Audit Log.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 6. BANKS & SYSTEM BALANCE */}
      {show("balances") && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge green">
                <Landmark size={17} />
              </div>
              <h2 className="card-title">6. Bank Accounts, eSewa &amp; System Balance</h2>
            </div>
            <Link href="/balances" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
              Go to Banks <ArrowRight size={14} />
            </Link>
          </div>
          <div className="card-body">
            <div className="two-col-grid">
              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--brand-navy)", marginBottom: 6 }}>
                  Bank &amp; Digital Wallets
                </div>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                  Your default bank (Muktinath Bikas Bank) is already set up. Click <strong>+ eSewa</strong> or <strong>+ Add Account</strong> to add Khalti or more bank accounts. Click any account card to filter its exact bank statement.
                </p>
              </div>
              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--brand-navy)", marginBottom: 6 }}>
                  Manual System Balance (Separate Record)
                </div>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                  If you also use an airline/bus portal or separate accounting software, go to <strong>System Balance → Record Balance</strong> once a day to log its number. It never messes with your Cash or Bank math — it just keeps a clean trend chart and comparison.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 7. REPORTS, COMPARE & BACKUP */}
      {show("reports") && (
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge">
                <BarChart3 size={17} />
              </div>
              <h2 className="card-title">7. Reports, Period Comparison &amp; Backups</h2>
            </div>
            <Link href="/reports" className="btn btn-ghost btn-sm" style={{ color: "var(--brand-primary)" }}>
              Go to Reports <ArrowRight size={14} />
            </Link>
          </div>
          <div className="card-body">
            <div className="three-col-grid">
              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--brand-navy)", marginBottom: 6 }}>
                  Compare Periods
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                  Open <strong>Reports → Compare</strong> to compare <em>This Month vs Last Month</em>, <em>7 Days</em>, <em>30 Days</em>, or any <em>Custom</em> date range with green/red % growth badges.
                </p>
              </div>
              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--brand-navy)", marginBottom: 6 }}>
                  Excel &amp; Print PDF
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                  Pick a Nepali Fiscal Year (like <strong>FY 2083/84</strong>) or All Time and click <strong>Excel (.xlsx)</strong> to download a styled multi-sheet workbook, or <strong>Print / PDF</strong> for paper copies.
                </p>
              </div>
              <div className="formula-box">
                <div style={{ fontWeight: 800, fontSize: 14, color: "var(--brand-navy)", marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
                  <ShieldCheck size={15} color="var(--green-text)" /> Backup &amp; Audit
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                  Under <strong>Audit &amp; Backup</strong>, see a history of every change made in the app, and download a full JSON backup file to keep a safe copy on your computer.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
