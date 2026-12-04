"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Calendar,
  CreditCard,
  Edit3,
  Eye,
  FileSpreadsheet,
  Landmark,
  Lock,
  Moon,
  Printer,
  Rocket,
  Search,
  Ticket,
  Trash2,
  Vault,
} from "lucide-react";

type TopicId = "start" | "tickets" | "payments" | "ledger" | "cash" | "reports";

const TOPICS: Array<{
  id: TopicId;
  label: string;
  sub: string;
  icon: React.ComponentType<{ size?: number }>;
}> = [
  { id: "start", label: "Start Here", sub: "First 2 mins", icon: Rocket },
  { id: "tickets", label: "Tickets", sub: "Book & edit", icon: Ticket },
  { id: "payments", label: "Payments", sub: "Dues & refunds", icon: CreditCard },
  { id: "ledger", label: "Ledger", sub: "Money in/out", icon: ArrowLeftRight },
  { id: "cash", label: "Daily Cash", sub: "Count & lock", icon: Vault },
  { id: "reports", label: "Reports", sub: "Print & Excel", icon: BarChart3 },
];

export default function UserGuidePage() {
  const [topic, setTopic] = useState<TopicId>("start");

  return (
    <div className="guide-shell">
      {/* Clean Hero */}
      <section className="guide-hero">
        <div>
          <h1 className="guide-hero-title">How to Use This App</h1>
          <p className="guide-hero-sub">
            Pick a topic below. Short steps, real examples, zero confusing words.
          </p>
        </div>
        <Link href="/tickets?tab=entry" className="btn btn-primary btn-sm">
          <Ticket size={14} /> Book a Ticket
        </Link>
      </section>

      {/* 6 Visual Topic Cards */}
      <nav className="guide-nav-grid" aria-label="Guide chapters">
        {TOPICS.map((item) => {
          const Icon = item.icon;
          const active = topic === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`guide-nav-card ${active ? "active" : ""}`}
              onClick={() => setTopic(item.id)}
            >
              <span className="guide-nav-icon">
                <Icon size={17} />
              </span>
              <div>
                <div className="guide-nav-label">{item.label}</div>
                <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{item.sub}</div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* CHAPTER 1: START HERE */}
      {topic === "start" && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">First-Time Setup (Takes 2 Minutes)</h2>
            <Link href="/tickets?tab=locations" className="btn btn-primary btn-xs">
              Open Setup <ArrowRight size={13} />
            </Link>
          </div>
          <div className="card-body stack-20">
            <div className="guide-steps">
              <div className="guide-step">
                <span className="guide-step-num">1</span>
                <div>
                  <div className="guide-step-title">Add your cities (Routes)</div>
                  <div className="guide-step-desc">
                    Go to <strong>Tickets → Routes</strong> and add cities like Nepalgunj, Kathmandu, Pokhara.
                  </div>
                </div>
              </div>
              <div className="guide-step">
                <span className="guide-step-num">2</span>
                <div>
                  <div className="guide-step-title">Add your staff names</div>
                  <div className="guide-step-desc">
                    Go to <strong>Tickets → Staff</strong> and add everyone who books tickets or takes cash.
                  </div>
                </div>
              </div>
              <div className="guide-step">
                <span className="guide-step-num">3</span>
                <div>
                  <div className="guide-step-title">Add your company info for printing</div>
                  <div className="guide-step-desc">
                    Click your name (top-right) → <strong>Company Settings</strong> to add address, phone &amp; PAN.
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 10 }}>
                Top Bar Shortcuts
              </div>
              <div className="guide-key-grid">
                <div className="guide-key-item">
                  <span className="guide-key-badge mono">Ctrl+K</span>
                  <div>
                    <div className="guide-step-title">Quick Search</div>
                    <div className="guide-step-desc">Find any ticket or voucher from any screen.</div>
                  </div>
                </div>
                <div className="guide-key-item">
                  <span className="guide-key-badge">
                    <Moon size={15} />
                  </span>
                  <div>
                    <div className="guide-step-title">Dark / Light Mode</div>
                    <div className="guide-step-desc">Easy on the eyes during evening shifts.</div>
                  </div>
                </div>
                <div className="guide-key-item">
                  <span className="guide-key-badge">AD/BS</span>
                  <div>
                    <div className="guide-step-title">English &amp; Nepali Dates</div>
                    <div className="guide-step-desc">Switches every date and calendar in the app.</div>
                  </div>
                </div>
                <div className="guide-key-item">
                  <span className="guide-key-badge">
                    <Calendar size={15} />
                  </span>
                  <div>
                    <div className="guide-step-title">Calendar Picker</div>
                    <div className="guide-step-desc">Click any date box to pick from the calendar.</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* CHAPTER 2: TICKETS */}
      {topic === "tickets" && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">How to Book a Ticket in 5 Seconds</h2>
            <Link href="/tickets?tab=entry" className="btn btn-primary btn-xs">
              Open Tickets <ArrowRight size={13} />
            </Link>
          </div>
          <div className="card-body stack-20">
            <div className="guide-steps">
              <div className="guide-step">
                <span className="guide-step-num">1</span>
                <div>
                  <div className="guide-step-title">Type Passenger Name</div>
                  <div className="guide-step-desc">
                    Ticket number is auto-filled for you. Phone number is optional.
                  </div>
                </div>
              </div>
              <div className="guide-step">
                <span className="guide-step-num">2</span>
                <div>
                  <div className="guide-step-title">Click a Quick Route chip</div>
                  <div className="guide-step-desc">
                    Clicking a chip fills <strong>From</strong>, <strong>To</strong>, and <strong>Fare</strong> in 1 click.
                  </div>
                </div>
              </div>
              <div className="guide-step">
                <span className="guide-step-num">3</span>
                <div>
                  <div className="guide-step-title">Pick Status &amp; Payment Method</div>
                  <div className="guide-step-desc">
                    Tap <strong>Paid / Pending / Partial / Refund</strong> and <strong>Cash / Bank / QR / eSewa</strong>.
                  </div>
                </div>
              </div>
              <div className="guide-step">
                <span className="guide-step-num">4</span>
                <div>
                  <div className="guide-step-title">Click Save &amp; Next (or press Ctrl + Enter)</div>
                  <div className="guide-step-desc">
                    Saves the ticket and gets the form ready for the next customer immediately.
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 10 }}>
                Row Buttons Explained
              </div>
              <div className="guide-key-grid">
                <div className="guide-key-item">
                  <span className="action-icon-btn view"><Eye size={14} /></span>
                  <div>
                    <div className="guide-step-title">View &amp; Print Receipt</div>
                    <div className="guide-step-desc">Prints a clean customer ticket receipt.</div>
                  </div>
                </div>
                <div className="guide-key-item">
                  <span className="action-icon-btn edit"><Edit3 size={14} /></span>
                  <div>
                    <div className="guide-step-title">Edit Ticket</div>
                    <div className="guide-step-desc">Fix any typo or fare in a popup modal.</div>
                  </div>
                </div>
                <div className="guide-key-item">
                  <span className="action-icon-btn delete"><Trash2 size={14} /></span>
                  <div>
                    <div className="guide-step-title">Delete Ticket</div>
                    <div className="guide-step-desc">Removes the ticket and its ledger entry.</div>
                  </div>
                </div>
                <div className="guide-key-item">
                  <span className="guide-key-badge"><FileSpreadsheet size={15} /></span>
                  <div>
                    <div className="guide-step-title">Bulk Paste Tab</div>
                    <div className="guide-step-desc">Copy rows from Excel and save 50+ tickets at once.</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* CHAPTER 3: PAYMENTS */}
      {topic === "payments" && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Collecting Due Money &amp; Refunds</h2>
            <Link href="/payments" className="btn btn-primary btn-xs">
              Open Payments <ArrowRight size={13} />
            </Link>
          </div>
          <div className="card-body stack-20">
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 10 }}>
                Real Example: Customer Pays in 2 Parts
              </div>
              <div className="guide-flow">
                <span className="guide-flow-pill">Ticket: Rs. 2,000</span>
                <ArrowRight size={15} color="var(--text-muted)" />
                <span className="guide-flow-pill" style={{ color: "var(--green-text)" }}>Day 1: Cash Rs. 1,000</span>
                <ArrowRight size={15} color="var(--text-muted)" />
                <span className="guide-flow-pill" style={{ color: "var(--amber-text)" }}>Due: Rs. 1,000</span>
                <ArrowRight size={15} color="var(--text-muted)" />
                <span className="guide-flow-pill" style={{ color: "var(--brand-primary)" }}>Day 2: Collect eSewa Rs. 1,000</span>
                <ArrowRight size={15} color="var(--text-muted)" />
                <span className="badge badge-paid">Paid ✓</span>
              </div>
            </div>

            <div className="guide-steps">
              <div className="guide-step">
                <span className="guide-step-num">1</span>
                <div>
                  <div className="guide-step-title">Never counts money twice</div>
                  <div className="guide-step-desc">
                    Clicking <strong>Collect</strong> adds only the <em>new</em> payment you just received.
                  </div>
                </div>
              </div>
              <div className="guide-step">
                <span className="guide-step-num">2</span>
                <div>
                  <div className="guide-step-title">Check who owes you in Credit Aging</div>
                  <div className="guide-step-desc">
                    Open the <strong>Credit Aging</strong> tab to see unpaid amounts grouped by <strong>0–7d</strong>, <strong>8–30d</strong>, and <strong>30+d</strong>.
                  </div>
                </div>
              </div>
              <div className="guide-step">
                <span className="guide-step-num">3</span>
                <div>
                  <div className="guide-step-title">Refunds update your balance automatically</div>
                  <div className="guide-step-desc">
                    Click <strong>Refund</strong> on a paid ticket to deduct the returned amount from the ledger.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* CHAPTER 4: LEDGER */}
      {topic === "ledger" && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Combined Ledger (Money In &amp; Out)</h2>
            <Link href="/transactions" className="btn btn-primary btn-xs">
              Open Ledger <ArrowRight size={13} />
            </Link>
          </div>
          <div className="card-body stack-20">
            <div className="two-col-grid">
              <div className="guide-step" style={{ borderColor: "var(--green-border)" }}>
                <span className="badge badge-green" style={{ fontSize: 13 }}>Dr. (+)</span>
                <div>
                  <div className="guide-step-title">Money Coming In</div>
                  <div className="guide-step-desc">
                    All ticket payments (Cash, Bank, QR, eSewa) and extra income. Balance goes <strong>UP</strong>.
                  </div>
                </div>
              </div>
              <div className="guide-step" style={{ borderColor: "var(--red-border)" }}>
                <span className="badge badge-red" style={{ fontSize: 13 }}>Cr. (−)</span>
                <div>
                  <div className="guide-step-title">Money Going Out</div>
                  <div className="guide-step-desc">
                    Fuel, office bills, salaries, and customer refunds. Balance goes <strong>DOWN</strong>.
                  </div>
                </div>
              </div>
            </div>

            <div className="guide-steps">
              <div className="guide-step">
                <span className="guide-step-num">1</span>
                <div>
                  <div className="guide-step-title">Record expenses with + New Voucher</div>
                  <div className="guide-step-desc">
                    Pick <strong>Money In</strong> or <strong>Money Out</strong>, type the amount &amp; reason, and save.
                  </div>
                </div>
              </div>
              <div className="guide-step">
                <span className="guide-step-num">2</span>
                <div>
                  <div className="guide-step-title">Edit or Delete anytime</div>
                  <div className="guide-step-desc">
                    Manual entries have Edit/Delete buttons. Ticket entries say <strong>Auto</strong> (edit the ticket to update them).
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* CHAPTER 5: DAILY CASH */}
      {topic === "cash" && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Closing Cash Every Evening</h2>
            <Link href="/daily-cash" className="btn btn-primary btn-xs">
              Open Daily Cash <ArrowRight size={13} />
            </Link>
          </div>
          <div className="card-body stack-20">
            <div className="guide-flow">
              <span className="guide-flow-pill">Opening Cash</span>
              <strong>+</strong>
              <span className="guide-flow-pill" style={{ color: "var(--green-text)" }}>Cash In</span>
              <strong>−</strong>
              <span className="guide-flow-pill" style={{ color: "var(--red-text)" }}>Cash Out</span>
              <strong>=</strong>
              <span className="guide-flow-pill" style={{ color: "var(--brand-primary)" }}>Expected Closing</span>
            </div>

            <div className="guide-steps">
              <div className="guide-step">
                <span className="guide-step-num">1</span>
                <div>
                  <div className="guide-step-title">Count the real cash in your drawer</div>
                  <div className="guide-step-desc">
                    Click <strong>Close Day</strong> and type the exact cash you counted.
                  </div>
                </div>
              </div>
              <div className="guide-step">
                <span className="guide-step-num">2</span>
                <div>
                  <div className="guide-step-title">Instant check: Balanced, Short, or Excess</div>
                  <div className="guide-step-desc">
                    If your count matches Expected Closing, you get a green <strong>Balanced</strong> badge.
                  </div>
                </div>
              </div>
              <div className="guide-step">
                <span className="guide-step-num">
                  <Lock size={13} />
                </span>
                <div>
                  <div className="guide-step-title">Automatic Day Lock</div>
                  <div className="guide-step-desc">
                    Closing locks that date so nobody edits it by mistake. Click <strong>Unlock Day</strong> anytime if you need to fix something.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* CHAPTER 6: REPORTS, BANKS & PRINT */}
      {topic === "reports" && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Reports, Printing &amp; Backups</h2>
            <Link href="/reports" className="btn btn-primary btn-xs">
              Open Reports <ArrowRight size={13} />
            </Link>
          </div>
          <div className="card-body stack-20">
            <div className="guide-key-grid">
              <div className="guide-key-item">
                <span className="guide-key-badge"><BarChart3 size={16} /></span>
                <div>
                  <div className="guide-step-title">Compare Periods</div>
                  <div className="guide-step-desc">Compare This Month vs Last Month or any custom dates.</div>
                </div>
              </div>
              <div className="guide-key-item">
                <span className="guide-key-badge"><FileSpreadsheet size={16} /></span>
                <div>
                  <div className="guide-step-title">Excel (.xlsx) Export</div>
                  <div className="guide-step-desc">Pick a Nepali Fiscal Year and download formatted Excel sheets.</div>
                </div>
              </div>
              <div className="guide-key-item">
                <span className="guide-key-badge"><Printer size={16} /></span>
                <div>
                  <div className="guide-step-title">Official A4 Print</div>
                  <div className="guide-step-desc">Prints with your logo, PAN, address, and 3 signature lines.</div>
                </div>
              </div>
              <div className="guide-key-item">
                <span className="guide-key-badge"><Landmark size={16} /></span>
                <div>
                  <div className="guide-step-title">Banks &amp; System Balance</div>
                  <div className="guide-step-desc">Add banks/eSewa or log daily manual balance in <strong>Banks &amp; System</strong>.</div>
                </div>
              </div>
              <div className="guide-key-item">
                <span className="guide-key-badge"><Search size={16} /></span>
                <div>
                  <div className="guide-step-title">Audit Log &amp; Weekly Backup</div>
                  <div className="guide-step-desc">Go to <strong>Reports → Audit &amp; Backup</strong> to download a full JSON backup.</div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
